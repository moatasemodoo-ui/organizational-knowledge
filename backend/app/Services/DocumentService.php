<?php

namespace App\Services;

use App\Exceptions\WorkflowException;
use App\Models\Document;
use App\Models\Note;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Managed Document lifecycle (Module 6) around the review pool:
 * promotion from a note, draft editing, new versions, manual archive,
 * and the plain-language status banner. The review transitions
 * themselves (submit / claim / decide) live in ReviewService.
 *
 * Authorization is NOT done here — controllers call
 * AuthorizationService::can() first (the golden rule).
 */
class DocumentService
{
    public function __construct(
        private DocumentContentService $content,
        private ReviewService $reviews,
        private AuditService $audit,
    ) {
    }

    /**
     * The one-button promotion: "حوّل إلى وثيقة رسمية وأرسل للمراجعة".
     * Creates the document from the note's CURRENT SAVED VERSION (a
     * snapshot — later note edits never change the document) AND submits
     * it for review, atomically: if nobody is eligible to review it, the
     * whole promotion is refused and no document is left behind.
     *
     * @throws WorkflowException no_saved_version | no_eligible_reviewer
     */
    public function promote(User $user, Note $note, ?Request $request = null): Document
    {
        $version = $note->versions()->orderByDesc('version_number')->first();

        if ($version === null) {
            throw new WorkflowException(
                'هذه الملاحظة ليس فيها إصدار محفوظ بعد. احفظ إصدارًا أولًا ثم حوّلها إلى وثيقة رسمية.',
                'no_saved_version',
                422,
                ['solutions' => ['افتح الملاحظة واضغط «حفظ إصدار»، ثم حاول التحويل مرة أخرى.']],
            );
        }

        return DB::transaction(function () use ($user, $note, $version, $request) {
            $document = Document::create([
                'note_id' => $note->id,
                'title' => $version->title,
                'author_id' => $note->owner_id,
                'department_id' => $note->department_id,
                'project_id' => $note->project_id,
                'confidentiality_level' => $note->confidentiality_level,
                'status' => Document::STATUS_DRAFT,
                'version_number' => 1,
                'content' => $version->content,
                'plain_text' => $version->plain_text,
            ]);

            $this->audit->record($user, 'document.created', 'document', $document->id, [
                'title' => $document->title,
                'note_id' => $note->id,
                'note_version' => $version->version_number,
            ], $request);

            // Same action, same transaction: straight into the queue.
            $this->reviews->submit($document, $user, $request);

            return $document->fresh();
        });
    }

    /**
     * Edit a DRAFT document (title + TipTap content). Approved documents
     * are never edited — this refuses every other state.
     *
     * @throws WorkflowException
     */
    public function updateDraft(User $user, Document $document, array $data, ?Request $request = null): Document
    {
        if (! $document->isDraft()) {
            throw new WorkflowException('لا يُعدَّل إلا المستند الذي في حالة مسودة.', 'not_draft', 409);
        }

        if (isset($data['title'])) {
            $document->title = trim($data['title']);
        }
        if (isset($data['content']) && is_array($data['content'])) {
            $document->content = $data['content'];
            $document->plain_text = $this->content->toPlainText($data['content']);
        }
        $document->save();

        $this->audit->record($user, 'document.updated', 'document', $document->id, [
            'title' => $document->title,
        ], $request);

        return $document;
    }

    /**
     * "New version" of an APPROVED document: a fresh draft successor
     * (v+1) the author edits, while the approved version stays the
     * official one. Only one draft successor may exist at a time.
     *
     * @throws WorkflowException
     */
    public function createNewVersion(User $user, Document $document, ?Request $request = null): Document
    {
        if (! $document->isApproved()) {
            throw new WorkflowException('إنشاء نسخة جديدة ممكن فقط للمستند المعتمد.', 'not_approved', 422);
        }

        $existing = $document->successor()->first();
        if ($existing !== null && $existing->isDraft()) {
            throw new WorkflowException(
                'توجد نسخة جديدة قيد الإعداد لهذا المستند بالفعل.',
                'draft_version_exists',
                409,
                ['existing_document_id' => $existing->id],
            );
        }
        if ($existing !== null) {
            // A successor that already went through review: version from
            // the newest document in the lineage instead.
            throw new WorkflowException(
                'لهذا المستند نسخة أحدث بالفعل؛ أنشئ النسخة الجديدة منها.',
                'draft_version_exists',
                409,
                ['existing_document_id' => $existing->id],
            );
        }

        $successor = Document::create([
            'note_id' => $document->note_id,
            'title' => $document->title,
            'author_id' => $document->author_id,
            'department_id' => $document->department_id,
            'project_id' => $document->project_id,
            'confidentiality_level' => $document->confidentiality_level,
            'status' => Document::STATUS_DRAFT,
            'version_number' => $document->version_number + 1,
            'supersedes_id' => $document->id,
            'content' => $document->content,
            'plain_text' => $document->plain_text,
        ]);

        $this->audit->record($user, 'document.version_created', 'document', $successor->id, [
            'title' => $successor->title,
            'supersedes_id' => $document->id,
            'version_number' => $successor->version_number,
        ], $request);

        return $successor;
    }

    /**
     * Manual archive of an approved document (Knowledge Manager / Admin).
     *
     * @throws WorkflowException
     */
    public function archive(User $user, Document $document, ?Request $request = null): Document
    {
        if (! $document->isApproved()) {
            throw new WorkflowException('لا يُؤرشف إلا المستند المعتمد.', 'not_approved', 422);
        }

        $document->update(['status' => Document::STATUS_ARCHIVED]);

        $this->audit->record($user, 'document.archived', 'document', $document->id, [
            'title' => $document->title,
            'reason' => 'manual',
        ], $request);

        // Phase 4: archived documents stay searchable (read-only).
        \App\Jobs\SyncSearchIndexJob::dispatch('document', $document->id);

        return $document;
    }

    /**
     * Plain-language status banner (DL-07): what state the document is
     * in, what happens next, and who must act — computed server-side so
     * every client shows the same words in either Arabic or English.
     *
     * @return array{state: string, summary: string, next_step: string, actor: string, actor_name: ?string}
     */
    public function statusBanner(Document $document, string $locale = 'ar'): array
    {
        if ($locale === 'en') {
            $title = '"'.$document->title.'"';

            return match ($document->status) {
                Document::STATUS_DRAFT => $document->rejection_reason !== null
                    ? [
                        'state' => $document->status,
                        'summary' => 'Returned for revision. Reason: '.$document->rejection_reason,
                        'next_step' => 'Update the content and submit it for review again.',
                        'actor' => 'author',
                        'actor_name' => null,
                    ]
                    : [
                        'state' => $document->status,
                        'summary' => 'Draft — this document has not been submitted for review yet.',
                        'next_step' => 'Submit it for review when it is ready.',
                        'actor' => 'author',
                        'actor_name' => null,
                    ],
                Document::STATUS_IN_REVIEW => $document->isClaimed()
                    ? [
                        'state' => $document->status,
                        'summary' => 'In review — currently claimed by '.($document->claimer?->full_name ?? 'a reviewer').'.',
                        'next_step' => 'Wait for the reviewer decision: approval or return with a written reason.',
                        'actor' => 'reviewer',
                        'actor_name' => $document->claimer?->full_name,
                    ]
                    : [
                        'state' => $document->status,
                        'summary' => 'Waiting for review — the first eligible reviewer to claim it will decide.',
                        'next_step' => 'An eligible reviewer in this department will claim and review it.',
                        'actor' => 'reviewers',
                        'actor_name' => null,
                    ],
                Document::STATUS_APPROVED => [
                    'state' => $document->status,
                    'summary' => 'Approved — this is the current official version of '.$title.'.',
                    'next_step' => $document->successor()->where('status', Document::STATUS_DRAFT)->exists()
                        ? 'A newer draft version is in progress; this version remains official until the new one is approved.'
                        : 'To make changes, create a new version; approved documents cannot be edited directly.',
                    'actor' => 'none',
                    'actor_name' => null,
                ],
                default => [ // archived
                    'state' => $document->status,
                    'summary' => 'Archived — previous version kept for reference only; no longer official.',
                    'next_step' => 'No action required.',
                    'actor' => 'none',
                    'actor_name' => null,
                ],
            };
        }

        $title = '«'.$document->title.'»';

        return match ($document->status) {
            Document::STATUS_DRAFT => $document->rejection_reason !== null
                ? [
                    'state' => $document->status,
                    'summary' => 'أُعيد هذا المستند إليك للتعديل. سبب الإعادة: '.$document->rejection_reason,
                    'next_step' => 'عدّل المحتوى ثم أعد إرساله للمراجعة.',
                    'actor' => 'author',
                    'actor_name' => null,
                ]
                : [
                    'state' => $document->status,
                    'summary' => 'مسودة — هذا المستند لم يُرسل للمراجعة بعد.',
                    'next_step' => 'أرسله للمراجعة عندما يصبح جاهزًا.',
                    'actor' => 'author',
                    'actor_name' => null,
                ],
            Document::STATUS_IN_REVIEW => $document->isClaimed()
                ? [
                    'state' => $document->status,
                    'summary' => 'قيد المراجعة — يتولى مراجعته الآن '.($document->claimer?->full_name ?? 'أحد المراجعين').'.',
                    'next_step' => 'انتظر قرار المراجع: موافقة، أو إعادة مع سبب مكتوب.',
                    'actor' => 'reviewer',
                    'actor_name' => $document->claimer?->full_name,
                ]
                : [
                    'state' => $document->status,
                    'summary' => 'بانتظار المراجعة — أول مراجع مؤهل يتولاها سيقرر بشأنها.',
                    'next_step' => 'سيتولى أحد المراجعين المؤهلين في القسم مراجعته.',
                    'actor' => 'reviewers',
                    'actor_name' => null,
                ],
            Document::STATUS_APPROVED => [
                'state' => $document->status,
                'summary' => 'معتمد — هذه هي النسخة الرسمية الحالية من المستند '.$title.'.',
                'next_step' => $document->successor()->where('status', Document::STATUS_DRAFT)->exists()
                    ? 'توجد نسخة جديدة قيد الإعداد؛ تبقى هذه النسخة هي المعتمدة حتى اعتماد الجديدة.'
                    : 'للتعديل أنشئ نسخة جديدة؛ لا يُعدَّل المستند المعتمد مباشرة.',
                'actor' => 'none',
                'actor_name' => null,
            ],
            default => [ // archived
                'state' => $document->status,
                'summary' => 'مؤرشف — نسخة سابقة للاطلاع فقط، لم تعد هي النسخة الرسمية.',
                'next_step' => 'لا إجراء مطلوبًا.',
                'actor' => 'none',
                'actor_name' => null,
            ],
        };
    }
}
