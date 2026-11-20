<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Document;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;

/**
 * DL-07 — "مهامي" (My Tasks): the review queue with waiting age, the
 * handovers I received, and my rejected documents with their reasons.
 */
class MyTasksTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;

    private Department $root;
    private Department $child;
    private User $author;
    private User $reviewer;

    protected function setUp(): void
    {
        parent::setUp();

        $this->root = Department::factory()->create(['name' => 'الإدارة العامة']);
        $this->child = Department::factory()->create(['name' => 'الشؤون الإدارية', 'parent_id' => $this->root->id]);

        $this->author = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_INTERNAL);
        $this->reviewer = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_INTERNAL, [User::CAPABILITY_REVIEW]);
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

    private function promotedDocument(): int
    {
        $this->asUser($this->author);
        $noteId = $this->postJson('/api/notes', [
            'title' => 'ملاحظة مهامي',
            'department_id' => $this->child->id,
            'content' => $this->doc('نص'),
        ])->assertCreated()->json('data.id');

        return $this->postJson("/api/notes/{$noteId}/promote")->assertCreated()->json('data.id');
    }

    public function test_reviewer_sees_queue_with_days_waiting(): void
    {
        $documentId = $this->promotedDocument();

        $this->asUser($this->reviewer);
        $tasks = $this->getJson('/api/my-tasks')->assertOk();
        $queue = $tasks->json('data.review_queue');
        $this->assertCount(1, $queue);
        $this->assertSame($documentId, $queue[0]['document_id']);
        $this->assertSame(0, $queue[0]['days_waiting']);
        $this->assertFalse($queue[0]['claimed_by_me']);

        // The standalone review-queue endpoint shows the same document.
        $this->getJson('/api/review-queue')->assertOk()->assertJsonCount(1, 'data');

        // The author does NOT see it in a review queue (not a reviewer),
        // and a claimed-by-other document leaves my queue.
        $this->travel(2)->days();
        $tasks = $this->getJson('/api/my-tasks')->assertOk();
        $this->assertSame(2, $tasks->json('data.review_queue.0.days_waiting'));

        $other = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_INTERNAL, [User::CAPABILITY_REVIEW]);
        $this->asUser($other);
        $this->postJson("/api/documents/{$documentId}/claim")->assertOk();

        $this->asUser($this->reviewer);
        $this->getJson('/api/my-tasks')->assertOk()->assertJsonCount(0, 'data.review_queue');
    }

    public function test_author_sees_rejected_documents_with_reason(): void
    {
        $documentId = $this->promotedDocument();

        $this->asUser($this->reviewer);
        $this->postJson("/api/documents/{$documentId}/claim")->assertOk();
        $this->postJson("/api/documents/{$documentId}/reject", ['reason' => 'راجع الأرقام في الجدول'])->assertOk();

        $this->asUser($this->author);
        $tasks = $this->getJson('/api/my-tasks')->assertOk();
        $rejected = $tasks->json('data.my_rejected');
        $this->assertCount(1, $rejected);
        $this->assertSame($documentId, $rejected[0]['document_id']);
        $this->assertSame('راجع الأرقام في الجدول', $rejected[0]['rejection_reason']);
        $this->assertSame($this->reviewer->full_name, $rejected[0]['decided_by_name']);

        // After resubmission the entry leaves "my rejected".
        $this->postJson("/api/documents/{$documentId}/submit")->assertOk();
        $this->getJson('/api/my-tasks')->assertOk()->assertJsonCount(0, 'data.my_rejected');
    }

    public function test_handovers_received_section_lists_transferred_items(): void
    {
        $km = $this->user(User::ROLE_KNOWLEDGE_MANAGER, $this->root, User::CLEARANCE_CONFIDENTIAL);
        \App\Models\Note::factory()->create([
            'owner_id' => $this->author->id,
            'department_id' => $this->child->id,
            'title' => 'ملاحظة ستنتقل',
        ]);

        $this->asUser($km);
        $this->postJson('/api/handovers', [
            'from_user_id' => $this->author->id,
            'successor_id' => $this->reviewer->id,
        ])->assertOk();

        $this->asUser($this->reviewer);
        $tasks = $this->getJson('/api/my-tasks')->assertOk();
        $received = $tasks->json('data.handovers_received');
        $this->assertCount(1, $received);
        $this->assertSame('note', $received[0]['item_type']);
        $this->assertSame('ملاحظة ستنتقل', $received[0]['item_title']);
        $this->assertSame($this->author->full_name, $received[0]['from_user_name']);
    }
}
