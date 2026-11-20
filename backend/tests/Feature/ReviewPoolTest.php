<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Document;
use App\Models\Notification;
use App\Models\User;
use App\Services\ReviewService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;

/**
 * Module 6 — the reviewer pool: eligibility = capability + same
 * department (incl. sub-departments) + clearance >= level + not the
 * author. First to claim decides alone; stale claims return to the
 * queue; 7 days without a decision escalates to the managers.
 */
class ReviewPoolTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;

    private Department $root;
    private Department $child;
    private Department $other;
    private User $km;
    private User $author;

    protected function setUp(): void
    {
        parent::setUp();

        $this->root = Department::factory()->create(['name' => 'الإدارة العامة']);
        $this->child = Department::factory()->create(['name' => 'الشؤون الإدارية', 'parent_id' => $this->root->id]);
        $this->other = Department::factory()->create(['name' => 'قسم آخر']);

        $this->km = $this->user(User::ROLE_KNOWLEDGE_MANAGER, $this->root, User::CLEARANCE_CONFIDENTIAL, [User::CAPABILITY_REVIEW]);
        $this->author = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_INTERNAL);
    }

    private function user(string $role, Department $dept, string $clearance, array $capabilities = []): User
    {
        $user = User::factory()->create([
            'role' => $role,
            'department_id' => $dept->id,
            'clearance' => $clearance,
            'password' => 'password123',
        ]);
        foreach ($capabilities as $capability) {
            $user->capabilities()->create(['capability' => $capability]);
        }

        return $user->fresh();
    }

    private function doc(string $text): array
    {
        return ['type' => 'doc', 'content' => [
            ['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => $text]]],
        ]];
    }

    /** Promote a fresh note by the author; returns the document id. */
    private function promotedDocument(array $noteOverrides = []): int
    {
        $this->asUser($this->author);
        $noteId = $this->postJson('/api/notes', array_merge([
            'title' => 'ملاحظة '.uniqid(),
            'department_id' => $this->child->id,
            'content' => $this->doc('نص للمراجعة'),
        ], $noteOverrides))->assertCreated()->json('data.id');

        return $this->postJson("/api/notes/{$noteId}/promote")->assertCreated()->json('data.id');
    }

    public function test_eligibility_matrix(): void
    {
        $document = Document::factory()->create([
            'author_id' => $this->author->id,
            'department_id' => $this->child->id,
            'confidentiality_level' => User::CLEARANCE_INTERNAL,
        ]);

        $reviews = app(ReviewService::class);

        $ok = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_INTERNAL, [User::CAPABILITY_REVIEW]);
        $noCapability = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_INTERNAL);
        $wrongDepartment = $this->user(User::ROLE_CONTRIBUTOR, $this->other, User::CLEARANCE_CONFIDENTIAL, [User::CAPABILITY_REVIEW]);
        $lowClearance = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_PUBLIC, [User::CAPABILITY_REVIEW]);
        // A parent-department reviewer IS eligible (membership includes
        // active sub-departments — the KM sits in the root department).
        $parentDept = $this->user(User::ROLE_KNOWLEDGE_MANAGER, $this->root, User::CLEARANCE_CONFIDENTIAL, [User::CAPABILITY_REVIEW]);

        $this->assertTrue($reviews->isEligible($ok, $document));
        $this->assertFalse($reviews->isEligible($noCapability, $document), 'no capability');
        $this->assertFalse($reviews->isEligible($wrongDepartment, $document), 'wrong department');
        $this->assertFalse($reviews->isEligible($lowClearance, $document), 'clearance below level');
        $this->assertTrue($reviews->isEligible($parentDept, $document), 'parent department');

        // The author is never eligible — even WITH the capability.
        $this->author->capabilities()->create(['capability' => User::CAPABILITY_REVIEW]);
        $this->assertFalse($reviews->isEligible($this->author->fresh(), $document), 'author');
    }

    public function test_submit_is_blocked_when_no_eligible_reviewer_exists(): void
    {
        // A department where nobody holds the review capability.
        $lonely = Department::factory()->create(['name' => 'قسم بلا مراجعين']);
        $lonelyAuthor = $this->user(User::ROLE_CONTRIBUTOR, $lonely, User::CLEARANCE_INTERNAL);

        $this->asUser($lonelyAuthor);
        $noteId = $this->postJson('/api/notes', [
            'title' => 'ملاحظة وحيدة',
            'department_id' => $lonely->id,
            'content' => $this->doc('نص'),
        ])->assertCreated()->json('data.id');

        $this->postJson("/api/notes/{$noteId}/promote")
            ->assertStatus(422)
            ->assertJsonPath('code', 'no_eligible_reviewer')
            ->assertJsonStructure(['solutions']);

        // Atomic: the refused promotion left no document behind.
        $this->assertSame(0, Document::count());
    }

    public function test_first_claim_locks_everyone_else_out(): void
    {
        $reviewerA = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_INTERNAL, [User::CAPABILITY_REVIEW]);
        $reviewerB = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_INTERNAL, [User::CAPABILITY_REVIEW]);
        $documentId = $this->promotedDocument();

        $this->asUser($reviewerA);
        $this->postJson("/api/documents/{$documentId}/claim")->assertOk()
            ->assertJsonPath('data.claimed_by', $reviewerA->id);

        // Second claim: refused — the claimer decides alone.
        $this->asUser($reviewerB);
        $this->postJson("/api/documents/{$documentId}/claim")->assertStatus(409)
            ->assertJsonPath('code', 'already_claimed');

        // The non-claimer cannot decide either.
        $this->postJson("/api/documents/{$documentId}/approve")->assertStatus(409)
            ->assertJsonPath('code', 'claimed_by_other');
        $this->postJson("/api/documents/{$documentId}/reject", ['reason' => 'سبب'])
            ->assertStatus(409)->assertJsonPath('code', 'claimed_by_other');

        // The author cannot claim their own document.
        $this->asUser($this->author);
        $this->postJson("/api/documents/{$documentId}/claim")->assertStatus(403)
            ->assertJsonPath('code', 'not_eligible_reviewer');
    }

    public function test_approve_by_claimer_notifies_author(): void
    {
        $reviewer = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_INTERNAL, [User::CAPABILITY_REVIEW]);
        $documentId = $this->promotedDocument();

        // Approving without claiming first is refused.
        $this->asUser($reviewer);
        $this->postJson("/api/documents/{$documentId}/approve")->assertStatus(409)
            ->assertJsonPath('code', 'not_claimed');

        $this->postJson("/api/documents/{$documentId}/claim")->assertOk();
        $this->postJson("/api/documents/{$documentId}/approve")->assertOk()
            ->assertJsonPath('data.status', Document::STATUS_APPROVED)
            ->assertJsonPath('data.decided_by', $reviewer->id);

        $this->assertDatabaseHas('notifications', [
            'user_id' => $this->author->id,
            'type' => Notification::TYPE_DOCUMENT_APPROVED,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'document.approved',
            'item_id' => $documentId,
        ]);
    }

    public function test_reject_requires_a_written_reason(): void
    {
        $reviewer = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_INTERNAL, [User::CAPABILITY_REVIEW]);
        $documentId = $this->promotedDocument();

        $this->asUser($reviewer);
        $this->postJson("/api/documents/{$documentId}/claim")->assertOk();

        $this->postJson("/api/documents/{$documentId}/reject", [])->assertStatus(422);
        $this->assertSame(Document::STATUS_IN_REVIEW, Document::find($documentId)->status);
    }

    public function test_reject_with_reason_returns_draft_and_notifies_author(): void
    {
        $reviewer = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_INTERNAL, [User::CAPABILITY_REVIEW]);
        $documentId = $this->promotedDocument();

        $this->asUser($reviewer);
        $this->postJson("/api/documents/{$documentId}/claim")->assertOk();
        $this->postJson("/api/documents/{$documentId}/reject", ['reason' => 'الأرقام غير موثقة'])
            ->assertOk()
            ->assertJsonPath('data.status', Document::STATUS_DRAFT)
            ->assertJsonPath('data.rejection_reason', 'الأرقام غير موثقة')
            ->assertJsonPath('data.claimed_by', null);

        $notification = Notification::where('user_id', $this->author->id)
            ->where('type', Notification::TYPE_DOCUMENT_REJECTED)->first();
        $this->assertNotNull($notification);
        $this->assertStringContainsString('الأرقام غير موثقة', $notification->body);
    }

    public function test_km_returns_stale_claim_to_queue_after_two_days(): void
    {
        $reviewerA = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_INTERNAL, [User::CAPABILITY_REVIEW]);
        $reviewerB = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_INTERNAL, [User::CAPABILITY_REVIEW]);
        $documentId = $this->promotedDocument();

        $this->asUser($reviewerA);
        $this->postJson("/api/documents/{$documentId}/claim")->assertOk();

        // Too soon: the claim is less than 2 days old.
        $this->asUser($this->km);
        $this->postJson("/api/documents/{$documentId}/return-to-queue")->assertStatus(422)
            ->assertJsonPath('code', 'claim_too_recent');

        // After 2 days the KM returns it; another reviewer can claim.
        $this->travel(3)->days();
        $this->postJson("/api/documents/{$documentId}/return-to-queue")->assertOk()
            ->assertJsonPath('data.claimed_by', null);

        $this->asUser($reviewerB);
        $this->postJson("/api/documents/{$documentId}/claim")->assertOk()
            ->assertJsonPath('data.claimed_by', $reviewerB->id);

        // The first claimer lost the decision.
        $this->asUser($reviewerA);
        $this->postJson("/api/documents/{$documentId}/approve")->assertStatus(409);
    }

    public function test_escalation_after_seven_days_notifies_managers_and_claimer_once(): void
    {
        $reviewer = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_INTERNAL, [User::CAPABILITY_REVIEW]);
        $documentId = $this->promotedDocument();

        $this->asUser($reviewer);
        $this->postJson("/api/documents/{$documentId}/claim")->assertOk();

        // 6 days: not yet.
        $this->travel(6)->days();
        Artisan::call('reviews:escalate');
        $this->assertSame(0, Notification::where('type', Notification::TYPE_REVIEW_ESCALATED)->count());

        // 8 days: escalated to the KM (department manager) + claimer reminded.
        $this->travel(2)->days();
        Artisan::call('reviews:escalate');
        $this->assertDatabaseHas('notifications', [
            'user_id' => $this->km->id,
            'type' => Notification::TYPE_REVIEW_ESCALATED,
        ]);
        $this->assertDatabaseHas('notifications', [
            'user_id' => $reviewer->id,
            'type' => Notification::TYPE_REVIEW_ESCALATED,
        ]);
        $this->assertNotNull(Document::find($documentId)->escalated_at);

        // Running again does not escalate twice.
        $before = Notification::where('type', Notification::TYPE_REVIEW_ESCALATED)->count();
        Artisan::call('reviews:escalate');
        $this->assertSame($before, Notification::where('type', Notification::TYPE_REVIEW_ESCALATED)->count());
    }
}
