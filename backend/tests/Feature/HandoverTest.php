<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Document;
use App\Models\HandoverTransfer;
use App\Models\Note;
use App\Models\Notification;
use App\Models\Project;
use App\Models\StoredFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;

/**
 * Module 5 — Handover as ownership transfer: one list of everything
 * the departing user owns, the per-item recipient rule (department +
 * clearance; never downgraded, never forced), per-item overrides,
 * files checked per file inside a folder, and the account-block guard.
 */
class HandoverTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;

    private Department $root;
    private Department $child;
    private User $admin;
    private User $km;
    private User $departing;
    private User $successor;      // child dept, internal — receives most items
    private User $seniorSuccessor; // root dept, confidential — receives everything

    protected function setUp(): void
    {
        parent::setUp();

        $this->root = Department::factory()->create(['name' => 'الإدارة العامة']);
        $this->child = Department::factory()->create(['name' => 'الشؤون الإدارية', 'parent_id' => $this->root->id]);

        $this->admin = $this->user(User::ROLE_ADMIN, $this->root, User::CLEARANCE_CONFIDENTIAL);
        $this->km = $this->user(User::ROLE_KNOWLEDGE_MANAGER, $this->root, User::CLEARANCE_CONFIDENTIAL);
        $this->departing = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_CONFIDENTIAL);
        $this->successor = $this->user(User::ROLE_CONTRIBUTOR, $this->child, User::CLEARANCE_INTERNAL);
        $this->seniorSuccessor = $this->user(User::ROLE_KNOWLEDGE_MANAGER, $this->root, User::CLEARANCE_CONFIDENTIAL);
    }

    private function user(string $role, Department $dept, string $clearance): User
    {
        return User::factory()->create([
            'role' => $role,
            'department_id' => $dept->id,
            'clearance' => $clearance,
            'password' => 'password123',
        ]);
    }

    /** Give the departing user one item of each type. */
    private function seedItems(): array
    {
        $note = Note::factory()->create([
            'owner_id' => $this->departing->id,
            'department_id' => $this->child->id,
            'confidentiality_level' => User::CLEARANCE_INTERNAL,
            'title' => 'ملاحظة المغادر',
        ]);
        $file = StoredFile::factory()->create([
            'owner_id' => $this->departing->id,
            'department_id' => $this->child->id,
            'confidentiality_level' => User::CLEARANCE_INTERNAL,
            'original_name' => 'تقرير.txt',
            'folder_path' => 'مشروع أ',
        ]);
        $document = Document::factory()->create([
            'author_id' => $this->departing->id,
            'department_id' => $this->child->id,
            'confidentiality_level' => User::CLEARANCE_INTERNAL,
            'title' => 'مستند المغادر',
        ]);
        $project = Project::factory()->create([
            'owner_id' => $this->departing->id,
            'department_id' => $this->child->id,
            'name' => 'مشروع المغادر',
        ]);

        return compact('note', 'file', 'document', 'project');
    }

    public function test_directory_is_manager_only_and_minimal(): void
    {
        $this->asUser($this->km);
        $response = $this->getJson('/api/handovers/directory')->assertOk();
        $this->assertNotEmpty($response->json('data'));
        $this->assertArrayHasKey('full_name', $response->json('data.0'));
        // Minimal on purpose: no phone numbers in the picker directory.
        $this->assertArrayNotHasKey('phone', $response->json('data.0'));

        $this->asUser($this->successor);
        $this->getJson('/api/handovers/directory')->assertForbidden();
    }

    public function test_items_list_shows_everything_the_user_owns(): void
    {
        $this->seedItems();

        $this->asUser($this->km);
        $response = $this->getJson("/api/handovers/{$this->departing->id}/items")->assertOk();
        $types = collect($response->json('data.items'))->pluck('item_type')->sort()->values()->all();
        $this->assertSame(['document', 'file', 'note', 'project'], $types);

        // A contributor may not run handovers.
        $this->asUser($this->successor);
        $this->getJson("/api/handovers/{$this->departing->id}/items")->assertForbidden();
    }

    public function test_full_transfer_changes_ownership_audits_and_notifies(): void
    {
        $items = $this->seedItems();

        $this->asUser($this->km);
        $response = $this->postJson('/api/handovers', [
            'from_user_id' => $this->departing->id,
            'successor_id' => $this->seniorSuccessor->id,
        ])->assertOk();

        $this->assertCount(4, $response->json('data.transferred'));
        $this->assertCount(0, $response->json('data.blocked'));

        $this->assertSame($this->seniorSuccessor->id, Note::find($items['note']->id)->owner_id);
        $this->assertSame($this->seniorSuccessor->id, StoredFile::find($items['file']->id)->owner_id);
        $this->assertSame($this->seniorSuccessor->id, Document::find($items['document']->id)->author_id);
        $this->assertSame($this->seniorSuccessor->id, Project::find($items['project']->id)->owner_id);

        $this->assertSame(4, HandoverTransfer::where('to_user_id', $this->seniorSuccessor->id)->count());
        $this->assertSame(4, \App\Models\AuditLog::where('action', 'ownership_transferred')->count());
        $this->assertDatabaseHas('notifications', [
            'user_id' => $this->seniorSuccessor->id,
            'type' => Notification::TYPE_HANDOVER_RECEIVED,
        ]);

        // Nothing left with the departing user.
        $this->getJson("/api/handovers/{$this->departing->id}/items")
            ->assertOk()->assertJsonCount(0, 'data.items');
    }

    public function test_confidential_item_is_blocked_for_lower_clearance_successor(): void
    {
        $secret = Note::factory()->create([
            'owner_id' => $this->departing->id,
            'department_id' => $this->child->id,
            'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL,
            'title' => 'ملاحظة سرية',
        ]);
        Note::factory()->create([
            'owner_id' => $this->departing->id,
            'department_id' => $this->child->id,
            'confidentiality_level' => User::CLEARANCE_INTERNAL,
            'title' => 'ملاحظة داخلية',
        ]);

        $this->asUser($this->km);
        $response = $this->postJson('/api/handovers', [
            'from_user_id' => $this->departing->id,
            'successor_id' => $this->successor->id, // internal clearance
        ])->assertOk();

        $this->assertCount(1, $response->json('data.transferred'));
        $blocked = $response->json('data.blocked');
        $this->assertCount(1, $blocked);
        $this->assertSame($secret->id, $blocked[0]['item_id']);
        $this->assertNotEmpty($blocked[0]['reason']);

        // The secret stays with the departing user, its level untouched…
        $secret->refresh();
        $this->assertSame($this->departing->id, $secret->owner_id);
        $this->assertSame(User::CLEARANCE_CONFIDENTIAL, $secret->confidentiality_level);

        // …and the successor never sees it anywhere.
        $this->asUser($this->successor);
        $this->getJson("/api/notes/{$secret->id}")->assertNotFound();
        $tasks = $this->getJson('/api/my-tasks')->assertOk();
        $titles = collect($tasks->json('data.handovers_received'))->pluck('item_title')->all();
        $this->assertNotContains('ملاحظة سرية', $titles);
        $this->assertContains('ملاحظة داخلية', $titles);
    }

    public function test_per_item_override_recipient(): void
    {
        $items = $this->seedItems();
        $secret = Note::factory()->create([
            'owner_id' => $this->departing->id,
            'department_id' => $this->child->id,
            'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL,
            'title' => 'سرية للمختص',
        ]);

        $this->asUser($this->km);
        $response = $this->postJson('/api/handovers', [
            'from_user_id' => $this->departing->id,
            'successor_id' => $this->successor->id,
            'overrides' => [[
                'item_type' => 'note',
                'item_id' => $secret->id,
                'successor_id' => $this->seniorSuccessor->id,
            ]],
        ])->assertOk();

        $this->assertCount(0, $response->json('data.blocked'));
        $this->assertSame($this->seniorSuccessor->id, Note::find($secret->id)->owner_id);
        $this->assertSame($this->successor->id, Note::find($items['note']->id)->owner_id);
    }

    public function test_folder_files_are_checked_per_file_not_per_folder(): void
    {
        $open = StoredFile::factory()->create([
            'owner_id' => $this->departing->id,
            'department_id' => $this->child->id,
            'confidentiality_level' => User::CLEARANCE_INTERNAL,
            'original_name' => 'عام.txt',
            'folder_path' => 'مجلد مشترك',
        ]);
        $closed = StoredFile::factory()->create([
            'owner_id' => $this->departing->id,
            'department_id' => $this->child->id,
            'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL,
            'original_name' => 'سري.txt',
            'folder_path' => 'مجلد مشترك',
        ]);

        $this->asUser($this->km);
        $response = $this->postJson('/api/handovers', [
            'from_user_id' => $this->departing->id,
            'successor_id' => $this->successor->id,
        ])->assertOk();

        $transferredIds = collect($response->json('data.transferred'))->pluck('item_id')->all();
        $blockedIds = collect($response->json('data.blocked'))->pluck('item_id')->all();
        $this->assertContains($open->id, $transferredIds);
        $this->assertContains($closed->id, $blockedIds);
        $this->assertSame($this->departing->id, StoredFile::find($closed->id)->owner_id);
    }

    public function test_preview_changes_nothing(): void
    {
        $items = $this->seedItems();

        $this->asUser($this->km);
        $this->postJson('/api/handovers/preview', [
            'from_user_id' => $this->departing->id,
            'successor_id' => $this->seniorSuccessor->id,
        ])->assertOk()->assertJsonCount(4, 'data.transferred');

        $this->assertSame($this->departing->id, Note::find($items['note']->id)->owner_id);
        $this->assertSame(0, HandoverTransfer::count());
    }

    public function test_account_cannot_be_blocked_while_items_are_owned(): void
    {
        $this->seedItems();

        $this->asUser($this->admin);
        $this->postJson("/api/auth/accounts/{$this->departing->id}/block")
            ->assertStatus(409)
            ->assertJsonPath('code', 'owns_items')
            ->assertJsonPath('count', 4);
        $this->assertSame(User::STATUS_ACTIVE, $this->departing->fresh()->status);

        // Hand everything over, then blocking works.
        $this->postJson('/api/handovers', [
            'from_user_id' => $this->departing->id,
            'successor_id' => $this->seniorSuccessor->id,
        ])->assertOk();

        $this->postJson("/api/auth/accounts/{$this->departing->id}/block")->assertOk();
        $this->assertSame(User::STATUS_DISABLED, $this->departing->fresh()->status);
    }

    public function test_suggest_ranks_who_can_receive_the_most(): void
    {
        $this->seedItems();
        // A fifth, confidential item: only confidential-clearance
        // candidates can receive everything.
        Note::factory()->create([
            'owner_id' => $this->departing->id,
            'department_id' => $this->child->id,
            'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL,
            'title' => 'ملاحظة سرية إضافية',
        ]);

        $this->asUser($this->km);
        $suggestions = collect($this->getJson("/api/handovers/{$this->departing->id}/suggest")
            ->assertOk()->json('data'));

        $this->assertNotEmpty($suggestions->all());
        // Whoever ranks first can receive all 5 items, nothing blocked.
        $this->assertSame(5, $suggestions[0]['transferable_count']);
        $this->assertSame(0, $suggestions[0]['blocked_count']);

        // The internal-clearance successor in the same department can
        // receive 4 of 5 — the confidential note is blocked for them.
        $successorEntry = $suggestions->firstWhere('user_id', $this->successor->id);
        $this->assertNotNull($successorEntry);
        $this->assertSame(4, $successorEntry['transferable_count']);
        $this->assertSame(1, $successorEntry['blocked_count']);
        $this->assertTrue($successorEntry['same_department']);
    }

    public function test_clearance_upgrade_request_and_admin_approval_unblocks_item(): void
    {
        $secret = Note::factory()->create([
            'owner_id' => $this->departing->id,
            'department_id' => $this->child->id,
            'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL,
            'title' => 'ملاحظة سرية للترقية',
        ]);

        // KM requests a clearance upgrade for internal successor (KH-03.4b).
        $this->asUser($this->km);
        $reqId = $this->postJson('/api/handovers/clearance-requests', [
            'from_user_id' => $this->departing->id,
            'successor_id' => $this->successor->id,
            'item_type' => 'note',
            'item_id' => $secret->id,
        ])->assertCreated()->json('data.id');

        $this->assertDatabaseHas('audit_logs', ['action' => 'handover.clearance_upgrade_requested', 'item_id' => $secret->id]);
        // Item stays untransferred before approval.
        $this->assertSame($this->departing->id, $secret->fresh()->owner_id);

        // Admin approves upgrade; successor clearance rises to confidential and handover now succeeds.
        $this->asUser($this->admin);
        $this->postJson("/api/auth/clearance-requests/{$reqId}/approve")->assertOk();
        $this->assertSame(User::CLEARANCE_CONFIDENTIAL, $this->successor->fresh()->clearance);
        $this->assertDatabaseHas('audit_logs', ['action' => 'user.clearance_upgraded', 'item_id' => $this->successor->id]);

        $this->asUser($this->km);
        $res = $this->postJson('/api/handovers', [
            'from_user_id' => $this->departing->id,
            'successor_id' => $this->successor->id,
        ])->assertOk();
        $this->assertCount(0, $res->json('data.blocked'));
        $this->assertSame($this->successor->id, $secret->fresh()->owner_id);
    }

    public function test_keep_blocked_items_temporarily_and_custody_list(): void
    {
        $secret = Note::factory()->create([
            'owner_id' => $this->departing->id,
            'department_id' => $this->child->id,
            'confidentiality_level' => User::CLEARANCE_CONFIDENTIAL,
            'title' => 'ملاحظة للعهدة المؤقتة',
        ]);

        $this->asUser($this->km);
        $res = $this->postJson('/api/handovers/keep-temporarily', [
            'from_user_id' => $this->departing->id,
            'items' => [['item_type' => 'note', 'item_id' => $secret->id]],
        ])->assertOk();

        $this->assertCount(1, $res->json('data.transferred'));
        $this->assertSame($this->km->id, $secret->fresh()->owner_id);
        $this->assertDatabaseHas('audit_logs', ['action' => 'handover.kept_temporarily', 'item_id' => $secret->id]);

        $this->getJson('/api/handovers/temporary-custody')
            ->assertOk()
            ->assertJsonPath('data.0.item_id', $secret->id);
    }
}
