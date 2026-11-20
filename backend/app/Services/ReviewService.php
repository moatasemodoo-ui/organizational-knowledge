<?php

namespace App\Services;

use App\Exceptions\WorkflowException;
use App\Models\Document;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

/**
 * The reviewer pool (Module 6 — the model the product owner chose).
 *
 * A user is an ELIGIBLE reviewer for a document iff ALL of these hold:
 *   (a) they have the review_approve capability,
 *   (b) they belong to the document's department (membership includes
 *       active sub-departments — the same scope rule as can()),
 *   (c) their clearance is >= the document's confidentiality level,
 *   (d) they are NOT the document's author.
 *
 * (a)+(b)+(c) are exactly AuthorizationService::can('documents.review'),
 * so eligibility lives HERE and only here, on top of the central check;
 * the queue, My Tasks, submit and claim all reuse it. The author never
 * chooses a reviewer: on submit the document enters the shared
 * department queue, every eligible reviewer is notified, and the FIRST
 * to claim it decides alone.
 */
class ReviewService
{
    /** Days a claim may sit undecided before a manager may return it. */
    public const CLAIM_RETURN_DAYS = 2;

    /** Days in review before `reviews:escalate` escalates to managers. */
    public const ESCALATION_DAYS = 7;

    public function __construct(
        private AuthorizationService $authz,
        private NotificationService $notifications,
        private AuditService $audit,
    ) {
    }

    /** The one eligibility rule — see the class docblock. */
    public function isEligible(User $user, Document $document): bool
    {
        if ((int) $user->id === (int) $document->author_id) {
            return false; // (d) the author never reviews their own document
        }

        if ($user->status !== User::STATUS_ACTIVE) {
            return false;
        }

        // (a) capability + (b) department scope + (c) clearance are the
        // central can() rule for documents.review. Eligibility is judged
        // against the review state, so the item is evaluated AS in_review
        // even while the document is still a draft (the submit check).
        return $this->authz->can($user, 'documents.review', [
            'department_id' => $document->department_id,
            'confidentiality_level' => $document->confidentiality_level,
            'status' => Document::STATUS_IN_REVIEW,
        ]);
    }

    /** @return Collection<int, User> every eligible reviewer for the document. */
    public function eligibleReviewers(Document $document): Collection
    {
        return User::where('status', User::STATUS_ACTIVE)
            ->where('id', '!=', $document->author_id)
            ->whereHas('capabilities', fn ($q) => $q->where('capability', User::CAPABILITY_REVIEW))
            ->with(['capabilities', 'department'])
            ->get()
            ->filter(fn (User $user) => $this->isEligible($user, $document))
            ->values();
    }

    /**
     * The review queue AS SEEN BY one user: documents in review that
     * they are eligible for and that are either unclaimed or claimed by
     * them, longest-waiting first. The Review page and My Tasks share
     * this exact view.
     *
     * @return Collection<int, Document>
     */
    public function queueFor(User $user): Collection
    {
        if (! $user->hasCapability(User::CAPABILITY_REVIEW)) {
            return new Collection;
        }

        return Document::with(['author', 'department', 'claimer'])
            ->where('status', Document::STATUS_IN_REVIEW)
            ->where('author_id', '!=', $user->id)
            ->where(function ($q) use ($user) {
                $q->whereNull('claimed_by')->orWhere('claimed_by', $user->id);
            })
            ->orderBy('submitted_at')
            ->get()
            ->filter(fn (Document $document) => $this->isEligible($user, $document))
            ->values();
    }

    /**
     * Submit a draft document to the department review queue.
     *
     * @throws WorkflowException no_eligible_reviewer when nobody could
     *         ever decide on it — the submit is blocked with guidance
     *         instead of stranding the document in an empty queue.
     */
    public function submit(Document $document, User $actor, ?Request $request = null): Document
    {
        if (! $document->isDraft()) {
            throw new WorkflowException('هذا المستند ليس مسودة، ولا يمكن إرساله للمراجعة الآن.', 'not_draft', 409);
        }

        $reviewers = $this->eligibleReviewers($document);
        if ($reviewers->isEmpty()) {
            throw new WorkflowException(
                'لا يوجد مراجع مؤهل لهذا المستند في قسمه حاليًا، لذلك لم يُرسل للمراجعة.',
                'no_eligible_reviewer',
                422,
                ['solutions' => [
                    'اطلب من مدير المعرفة منح صلاحية المراجعة والاعتماد لزميل في نفس القسم.',
                    'أو اطلب رفع مستوى تصريح زميل لديه صلاحية المراجعة ليطابق مستوى سرية المستند.',
                ]],
            );
        }

        $document->update([
            'status' => Document::STATUS_IN_REVIEW,
            'submitted_at' => now(),
            'claimed_by' => null,
            'claimed_at' => null,
            'decided_by' => null,
            'decided_at' => null,
            'rejection_reason' => null,
            'escalated_at' => null,
        ]);

        $this->notifications->notifyMany(
            $reviewers,
            Notification::TYPE_DOCUMENT_FOR_REVIEW,
            'مستند جديد بانتظار المراجعة',
            'المستند «'.$document->title.'» في قسمك بانتظار من يتولى مراجعته.',
            ['document_id' => $document->id],
        );

        $this->audit->record($actor, 'document.submitted', 'document', $document->id, [
            'title' => $document->title,
            'eligible_reviewers' => $reviewers->count(),
        ], $request);

        return $document;
    }

    /**
     * Claim a queued document: the first eligible reviewer to claim
     * locks it and decides alone.
     *
     * @throws WorkflowException
     */
    public function claim(Document $document, User $user, ?Request $request = null): Document
    {
        if (! $document->isInReview()) {
            throw new WorkflowException('هذا المستند ليس قيد المراجعة الآن.', 'not_in_review', 409);
        }

        if (! $this->isEligible($user, $document)) {
            throw new WorkflowException('أنت لست من المراجعين المؤهلين لهذا المستند.', 'not_eligible_reviewer', 403);
        }

        if ($document->isClaimed()) {
            if ((int) $document->claimed_by === (int) $user->id) {
                return $document; // already mine — claiming again changes nothing
            }
            throw new WorkflowException('تولى مراجع آخر هذا المستند بالفعل، وهو من يقرر بشأنه وحده.', 'already_claimed', 409);
        }

        $document->update(['claimed_by' => $user->id, 'claimed_at' => now()]);

        $this->audit->record($user, 'document.claimed', 'document', $document->id, [
            'title' => $document->title,
        ], $request);

        return $document;
    }

    /** @throws WorkflowException */
    public function approve(Document $document, User $user, ?Request $request = null): Document
    {
        $this->assertClaimer($document, $user);

        $document->update([
            'status' => Document::STATUS_APPROVED,
            'decided_by' => $user->id,
            'decided_at' => now(),
            'claimed_by' => null,
            'claimed_at' => null,
            'rejection_reason' => null,
        ]);

        // Approving a new version archives the version it supersedes:
        // the old approved text stays readable, read-only, forever.
        if ($document->supersedes_id !== null) {
            $previous = Document::find($document->supersedes_id);
            if ($previous !== null && $previous->isApproved()) {
                $previous->update(['status' => Document::STATUS_ARCHIVED]);
                $this->audit->record($user, 'document.archived', 'document', $previous->id, [
                    'title' => $previous->title,
                    'reason' => 'superseded',
                    'superseded_by' => $document->id,
                ], $request);
            }
        }

        $author = $document->author()->first();
        if ($author !== null) {
            $this->notifications->notify(
                $author,
                Notification::TYPE_DOCUMENT_APPROVED,
                'تمت الموافقة على مستندك',
                'المستند «'.$document->title.'» أصبح معتمدًا الآن.',
                ['document_id' => $document->id],
            );
        }

        $this->audit->record($user, 'document.approved', 'document', $document->id, [
            'title' => $document->title,
            'version_number' => $document->version_number,
        ], $request);

        // Phase 4: an approved document becomes searchable; the
        // superseded version (now archived) stays searchable too.
        \App\Jobs\SyncSearchIndexJob::dispatch('document', $document->id);
        if ($document->supersedes_id !== null) {
            \App\Jobs\SyncSearchIndexJob::dispatch('document', (int) $document->supersedes_id);
        }

        return $document;
    }

    /**
     * Reject: the document returns to Draft WITH a written reason
     * (the reason is required by the request validation).
     *
     * @throws WorkflowException
     */
    public function reject(Document $document, User $user, string $reason, ?Request $request = null): Document
    {
        $this->assertClaimer($document, $user);

        $document->update([
            'status' => Document::STATUS_DRAFT,
            'decided_by' => $user->id,
            'decided_at' => now(),
            'claimed_by' => null,
            'claimed_at' => null,
            'rejection_reason' => $reason,
        ]);

        $author = $document->author()->first();
        if ($author !== null) {
            $this->notifications->notify(
                $author,
                Notification::TYPE_DOCUMENT_REJECTED,
                'أُعيد مستندك للتعديل',
                'المستند «'.$document->title.'» أُعيد إليك. سبب الإعادة: '.$reason,
                ['document_id' => $document->id, 'rejection_reason' => $reason],
            );
        }

        $this->audit->record($user, 'document.rejected', 'document', $document->id, [
            'title' => $document->title,
            'reason' => $reason,
        ], $request);

        return $document;
    }

    /**
     * A Knowledge Manager / Admin returns a stale claim (undecided for
     * more than CLAIM_RETURN_DAYS) to the shared queue.
     *
     * @throws WorkflowException
     */
    public function returnToQueue(Document $document, User $manager, ?Request $request = null): Document
    {
        if (! $document->isInReview() || ! $document->isClaimed()) {
            throw new WorkflowException('هذا المستند ليس بيد مراجع الآن، فلا شيء يُعاد إلى القائمة.', 'not_claimed', 422);
        }

        if ($document->claimed_at !== null && $document->claimed_at->gt(now()->subDays(self::CLAIM_RETURN_DAYS))) {
            throw new WorkflowException(
                'لا يمكن إعادة المستند إلى القائمة قبل مرور '.self::CLAIM_RETURN_DAYS.' أيام على تولي المراجع له.',
                'claim_too_recent',
                422,
            );
        }

        $previousClaimer = $document->claimed_by;
        $document->update(['claimed_by' => null, 'claimed_at' => null]);

        // Back in the queue: every eligible reviewer (including the
        // previous claimer) is told it is waiting again.
        $this->notifications->notifyMany(
            $this->eligibleReviewers($document),
            Notification::TYPE_DOCUMENT_FOR_REVIEW,
            'مستند عاد إلى قائمة المراجعة',
            'المستند «'.$document->title.'» عاد إلى قائمة الانتظار وبانتظار من يتولى مراجعته.',
            ['document_id' => $document->id],
        );

        $this->audit->record($manager, 'document.returned_to_queue', 'document', $document->id, [
            'title' => $document->title,
            'previous_claimer_id' => $previousClaimer,
        ], $request);

        return $document;
    }

    /**
     * Escalation pass (run daily by `reviews:escalate`): documents that
     * have waited ESCALATION_DAYS or more are escalated ONCE to the
     * Knowledge Managers / Admins of their department, and a claimed
     * document's claimer gets a reminder. Returns how many documents
     * were escalated. "Now" comes from the clock, so tests time-travel.
     */
    public function escalateOverdue(): int
    {
        $overdue = Document::where('status', Document::STATUS_IN_REVIEW)
            ->whereNotNull('submitted_at')
            ->where('submitted_at', '<=', now()->subDays(self::ESCALATION_DAYS))
            ->whereNull('escalated_at')
            ->get();

        foreach ($overdue as $document) {
            $days = $document->daysWaiting();

            $managers = User::where('status', User::STATUS_ACTIVE)
                ->whereIn('role', [User::ROLE_ADMIN, User::ROLE_KNOWLEDGE_MANAGER])
                ->with('department')
                ->get()
                ->filter(fn (User $u) => in_array((int) $document->department_id, $u->accessibleDepartmentIds(), true));

            $this->notifications->notifyMany(
                $managers,
                Notification::TYPE_REVIEW_ESCALATED,
                'مستند متأخر في المراجعة',
                'المستند «'.$document->title.'» ينتظر المراجعة منذ '.$days.' أيام دون قرار.',
                ['document_id' => $document->id, 'days_waiting' => $days],
            );

            if ($document->isClaimed()) {
                $claimer = $document->claimer()->first();
                if ($claimer !== null) {
                    $this->notifications->notify(
                        $claimer,
                        Notification::TYPE_REVIEW_ESCALATED,
                        'تذكير: مستند بانتظار قرارك',
                        'المستند «'.$document->title.'» بين يديك منذ '.$days.' أيام. وافق عليه أو أعده مع سبب.',
                        ['document_id' => $document->id, 'days_waiting' => $days],
                    );
                }
            }

            $document->update(['escalated_at' => now()]);
            $this->audit->record(null, 'document.escalated', 'document', $document->id, [
                'title' => $document->title,
                'days_waiting' => $days,
            ]);
        }

        return $overdue->count();
    }

    /** @throws WorkflowException when the user is not the deciding claimer. */
    private function assertClaimer(Document $document, User $user): void
    {
        if (! $document->isInReview()) {
            throw new WorkflowException('هذا المستند ليس قيد المراجعة الآن.', 'not_in_review', 409);
        }

        if (! $document->isClaimed()) {
            throw new WorkflowException('تولَّ مراجعة هذا المستند أولًا لتتمكن من القرار بشأنه.', 'not_claimed', 409);
        }

        if ((int) $document->claimed_by !== (int) $user->id) {
            throw new WorkflowException('هذا المستند بيد مراجع آخر، وهو وحده من يقرر بشأنه.', 'claimed_by_other', 409);
        }
    }
}
