<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Document;
use App\Models\Note;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;

/**
 * Module 6 — Document lifecycle: one-button promotion (create + submit
 * atomically from the note's saved version), draft editing, the
 * new-version rule (approved is never edited; approving v2 archives
 * v1), manual archive, and the plain-language status banner.
 */
class DocumentLifecycleTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;

    private Department $root;
    private Department $child;
    private User $km;
    private User $author;
    private User $reviewer;

    protected function setUp(): void
    {
        parent::setUp();

        $this->root = Department::factory()->create(['name' => 'الإدارة العامة']);
        $this->child = Department::factory()->create(['name' => 'الشؤون الإدارية', 'parent_id' => $this->root->id]);

        $this->km = $this->user(User::ROLE_KNOWLEDGE_MANAGER, $this->root, User::CLEARANCE_CONFIDENTIAL, [User::CAPABILITY_REVIEW]);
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

        return $user;
    }

    private function doc(string $text): array
    {
        return ['type' => 'doc', 'content' => [
            ['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => $text]]],
        ]];
    }

    /** A note WITH a saved version (the API create saves version 1). */
    private function createNote(User $as, array $overrides = []): int
    {
        $this->asUser($as);

        return $this->postJson('/api/notes', array_merge([
            'title' => 'ملاحظة للتحويل',
            'department_id' => $this->child->id,
            'content' => $this->doc('النص الأصلي'),
        ], $overrides))->assertCreated()->json('data.id');
    }

    private function promote(User $as, int $noteId): \Illuminate\Testing\TestResponse
    {
        $this->asUser($as);

        return $this->postJson("/api/notes/{$noteId}/promote");
    }

    public function test_promotion_creates_and_submits_atomically(): void
    {
        $noteId = $this->createNote($this->author);

        $response = $this->promote($this->author, $noteId);
        $response->assertCreated()
            ->assertJsonPath('data.status', Document::STATUS_IN_REVIEW)
            ->assertJsonPath('data.version_number', 1)
            ->assertJsonPath('data.author_id', $this->author->id)
            ->assertJsonPath('data.note_id', $noteId)
            ->assertJsonPath('data.plain_text', 'النص الأصلي');

        $document = Document::first();
        $this->assertNotNull($document->submitted_at);
        // Both eligible reviewers (KM + reviewer) were notified.
        $this->assertDatabaseHas('notifications', [
            'user_id' => $this->reviewer->id,
            'type' => 'document_for_review',
        ]);
        $this->assertDatabaseHas('notifications', [
            'user_id' => $this->km->id,
            'type' => 'document_for_review',
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'document.submitted',
            'item_type' => 'document',
            'item_id' => $document->id,
        ]);
    }

    public function test_promotion_snapshots_the_saved_version_not_later_note_edits(): void
    {
        $noteId = $this->createNote($this->author);
        $documentId = $this->promote($this->author, $noteId)->json('data.id');

        // The note moves on with a new saved version…
        $this->asUser($this->author);
        $this->postJson("/api/notes/{$noteId}/versions", [
            'content' => $this->doc('نص معدّل بعد التحويل'),
        ])->assertCreated();

        // …but the document keeps the snapshot it was promoted from.
        $this->assertSame('النص الأصلي', Document::find($documentId)->plain_text);
    }

    public function test_promotion_without_saved_version_is_a_guided_422(): void
    {
        // A note row that never had a version saved (factory-made).
        $note = Note::factory()->create([
            'owner_id' => $this->author->id,
            'department_id' => $this->child->id,
        ]);
        $this->assertSame(0, $note->versions()->count());

        $this->promote($this->author, $note->id)
            ->assertStatus(422)
            ->assertJsonPath('code', 'no_saved_version');

        $this->assertSame(0, Document::count());
    }

    public function test_draft_document_can_be_edited_and_resubmitted_after_rejection(): void
    {
        $noteId = $this->createNote($this->author);
        $documentId = $this->promote($this->author, $noteId)->json('data.id');

        // Reviewer claims + rejects → back to draft.
        $this->asUser($this->reviewer);
        $this->postJson("/api/documents/{$documentId}/claim")->assertOk();
        $this->postJson("/api/documents/{$documentId}/reject", ['reason' => 'أضف الأرقام'])->assertOk()
            ->assertJsonPath('data.status', Document::STATUS_DRAFT);

        // The author edits the draft content…
        $this->asUser($this->author);
        $this->putJson("/api/documents/{$documentId}", [
            'content' => $this->doc('النص بعد إضافة الأرقام'),
        ])->assertOk()->assertJsonPath('data.plain_text', 'النص بعد إضافة الأرقام');

        // …and submits again: reason cleared, back in the queue.
        $this->postJson("/api/documents/{$documentId}/submit")->assertOk()
            ->assertJsonPath('data.status', Document::STATUS_IN_REVIEW)
            ->assertJsonPath('data.rejection_reason', null);
    }

    public function test_approved_document_cannot_be_edited_directly(): void
    {
        $noteId = $this->createNote($this->author);
        $documentId = $this->promote($this->author, $noteId)->json('data.id');

        $this->asUser($this->reviewer);
        $this->postJson("/api/documents/{$documentId}/claim")->assertOk();
        $this->postJson("/api/documents/{$documentId}/approve")->assertOk();

        $this->asUser($this->author);
        $this->putJson("/api/documents/{$documentId}", [
            'content' => $this->doc('محاولة تعديل مباشر'),
        ])->assertForbidden();

        $this->assertSame('النص الأصلي', Document::find($documentId)->plain_text);
    }

    public function test_new_version_flow_approving_v2_archives_v1(): void
    {
        $noteId = $this->createNote($this->author);
        $v1 = $this->promote($this->author, $noteId)->json('data.id');

        $this->asUser($this->reviewer);
        $this->postJson("/api/documents/{$v1}/claim")->assertOk();
        $this->postJson("/api/documents/{$v1}/approve")->assertOk()
            ->assertJsonPath('data.status', Document::STATUS_APPROVED);

        // New version: a draft successor; v1 stays approved meanwhile.
        $this->asUser($this->author);
        $v2 = $this->postJson("/api/documents/{$v1}/new-version")->assertCreated()
            ->assertJsonPath('data.status', Document::STATUS_DRAFT)
            ->assertJsonPath('data.version_number', 2)
            ->assertJsonPath('data.supersedes_id', $v1)
            ->json('data.id');
        $this->assertSame(Document::STATUS_APPROVED, Document::find($v1)->status);

        // A second draft successor is refused while v2 is in progress.
        $this->postJson("/api/documents/{$v1}/new-version")->assertStatus(409)
            ->assertJsonPath('code', 'draft_version_exists');

        // Edit v2, submit, claim, approve → v1 archives automatically.
        $this->putJson("/api/documents/{$v2}", ['content' => $this->doc('نص النسخة الثانية')])->assertOk();
        $this->postJson("/api/documents/{$v2}/submit")->assertOk();
        $this->asUser($this->reviewer);
        $this->postJson("/api/documents/{$v2}/claim")->assertOk();
        $this->postJson("/api/documents/{$v2}/approve")->assertOk()
            ->assertJsonPath('data.status', Document::STATUS_APPROVED);

        $this->assertSame(Document::STATUS_ARCHIVED, Document::find($v1)->status);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'document.archived',
            'item_type' => 'document',
            'item_id' => $v1,
        ]);
    }

    public function test_manual_archive_by_km_and_not_by_contributor(): void
    {
        $noteId = $this->createNote($this->author);
        $documentId = $this->promote($this->author, $noteId)->json('data.id');

        $this->asUser($this->reviewer);
        $this->postJson("/api/documents/{$documentId}/claim")->assertOk();
        $this->postJson("/api/documents/{$documentId}/approve")->assertOk();

        $this->asUser($this->author);
        $this->postJson("/api/documents/{$documentId}/archive")->assertForbidden();

        $this->asUser($this->km);
        $this->postJson("/api/documents/{$documentId}/archive")->assertOk()
            ->assertJsonPath('data.status', Document::STATUS_ARCHIVED);
    }

    public function test_status_banner_is_plain_language_per_state(): void
    {
        $noteId = $this->createNote($this->author);
        $documentId = $this->promote($this->author, $noteId)->json('data.id');

        $this->asUser($this->author);
        $banner = $this->getJson("/api/documents/{$documentId}")->assertOk()
            ->json('data.status_banner');
        $this->assertSame('in_review', $banner['state']);
        $this->assertStringContainsString('بانتظار المراجعة', $banner['summary']);
        $this->assertSame('reviewers', $banner['actor']);

        $enBanner = $this->getJson("/api/documents/{$documentId}", ['X-Locale' => 'en'])
            ->assertOk()
            ->json('data.status_banner');
        $this->assertStringContainsString('Waiting for review', $enBanner['summary']);

        // Claimed: the banner names who holds it.
        $this->asUser($this->reviewer);
        $this->postJson("/api/documents/{$documentId}/claim")->assertOk();
        $banner = $this->getJson("/api/documents/{$documentId}")->json('data.status_banner');
        $this->assertSame('reviewer', $banner['actor']);
        $this->assertSame($this->reviewer->full_name, $banner['actor_name']);

        // Approved: official-version wording.
        $this->postJson("/api/documents/{$documentId}/approve")->assertOk();
        $this->asUser($this->author);
        $banner = $this->getJson("/api/documents/{$documentId}")->json('data.status_banner');
        $this->assertStringContainsString('معتمد', $banner['summary']);
        $enApproved = $this->getJson("/api/documents/{$documentId}", ['X-Locale' => 'en'])
            ->json('data.status_banner');
        $this->assertStringContainsString('Approved', $enApproved['summary']);
    }

    public function test_documents_list_filters_and_visibility(): void
    {
        $noteId = $this->createNote($this->author);
        $documentId = $this->promote($this->author, $noteId)->json('data.id');

        $this->asUser($this->author);
        $this->getJson('/api/documents?mine=1')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/documents?status=approved')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/documents?status=in_review')->assertOk()->assertJsonCount(1, 'data');

        // A user from another department cannot even see it exists.
        $outsider = $this->user(User::ROLE_CONTRIBUTOR, Department::factory()->create(), User::CLEARANCE_CONFIDENTIAL);
        $this->asUser($outsider);
        $this->getJson("/api/documents/{$documentId}")->assertNotFound();
        $this->getJson('/api/documents')->assertOk()->assertJsonCount(0, 'data');
    }
}
