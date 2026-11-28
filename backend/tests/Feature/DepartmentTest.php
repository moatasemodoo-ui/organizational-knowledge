<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Department;
use App\Models\Document;
use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Module 1 & SC-02 — departments: tree, System Admin lifecycle (create/rename/move/archive), reason & blocker resolution. */
class DepartmentTest extends TestCase
{
    use RefreshDatabase;

    private Department $root;
    private Department $child;
    private Department $adminDept;

    protected function setUp(): void
    {
        parent::setUp();
        $this->adminDept = Department::factory()->create(['name' => 'الإدارة التنفيذية']);
        $this->root = Department::factory()->create(['name' => 'الإدارة العامة']);
        $this->child = Department::factory()->create(['name' => 'الشؤون الإدارية', 'parent_id' => $this->root->id]);
    }

    private function tokenFor(string $role, string $username, ?Department $dept = null): string
    {
        User::factory()->create([
            'username' => $username,
            'role' => $role,
            'department_id' => ($dept ?? $this->adminDept)->id,
        ]);

        return $this->postJson('/api/auth/login', ['username' => $username, 'password' => 'password123'])->json('token');
    }

    public function test_tree_returns_nested_children(): void
    {
        $token = $this->tokenFor(User::ROLE_VIEWER, '1003', $this->root);

        $response = $this->getJson('/api/departments', ['Authorization' => 'Bearer '.$token]);
        $response->assertOk();

        $rootNode = collect($response->json('data'))->firstWhere('id', $this->root->id);
        $this->assertNotNull($rootNode);
        $this->assertSame('الإدارة العامة', $rootNode['name']);
        $this->assertSame('الشؤون الإدارية', $rootNode['children'][0]['name']);
    }

    public function test_create_rename_move_archive_are_system_admin_only(): void
    {
        $kmToken = $this->tokenFor(User::ROLE_KNOWLEDGE_MANAGER, '1001', $this->root);
        $viewerToken = $this->tokenFor(User::ROLE_VIEWER, '1003', $this->root);
        $reason = 'Authorized organizational update';

        foreach ([$kmToken, $viewerToken] as $token) {
            $headers = ['Authorization' => 'Bearer '.$token];
            $this->postJson('/api/departments', ['name' => 'IT', 'parent_id' => $this->root->id, 'reason' => $reason], $headers)
                ->assertForbidden();
            $this->putJson("/api/departments/{$this->child->id}", ['name' => 'Renamed', 'reason' => $reason], $headers)
                ->assertForbidden();
            $this->getJson("/api/departments/{$this->child->id}/move-preview?parent_id=", $headers)
                ->assertForbidden();
            $this->postJson("/api/departments/{$this->child->id}/move", ['parent_id' => null, 'reason' => $reason], $headers)
                ->assertForbidden();
            $this->getJson("/api/departments/{$this->child->id}/archive-check", $headers)
                ->assertForbidden();
            $this->postJson("/api/departments/{$this->child->id}/archive", ['reason' => $reason], $headers)
                ->assertForbidden();
        }
    }

    public function test_create_and_rename_require_reason_and_enforce_case_insensitive_sibling_uniqueness_including_archived(): void
    {
        $adminToken = $this->tokenFor(User::ROLE_ADMIN, 'admin1');
        $headers = ['Authorization' => 'Bearer '.$adminToken];

        // Reason validation
        $this->postJson('/api/departments', ['name' => 'Research', 'reason' => '   '], $headers)
            ->assertUnprocessable();

        // Create succeeds with bilingual display names & description
        $created = $this->postJson('/api/departments', [
            'name' => 'Engineering',
            'description' => 'Core engineering division',
            'name_ar' => 'الهندسة',
            'name_en' => 'Engineering',
            'parent_id' => $this->root->id,
            'reason' => 'Add engineering department',
        ], $headers)->assertCreated();
        $deptId = $created->json('data.id');
        $this->assertSame('الهندسة', $created->json('data.name_ar'));
        $this->assertSame('Core engineering division', $created->json('data.description'));

        // Case-insensitive sibling uniqueness blocks 'engineering' under same parent
        $this->postJson('/api/departments', [
            'name' => 'engineering',
            'parent_id' => $this->root->id,
            'reason' => 'Duplicate test',
        ], $headers)->assertUnprocessable();

        // Archive it and verify archived sibling still blocks same name under same parent
        $this->postJson("/api/departments/{$deptId}/archive", ['reason' => 'Closing unit'], $headers)->assertOk();
        $this->postJson('/api/departments', [
            'name' => 'ENGINEERING',
            'parent_id' => $this->root->id,
            'reason' => 'Reuse archived sibling name',
        ], $headers)->assertUnprocessable();

        // Same name IS allowed under a different parent
        $this->postJson('/api/departments', [
            'name' => 'Engineering',
            'parent_id' => $this->adminDept->id,
            'reason' => 'Engineering under executive unit',
        ], $headers)->assertCreated();

        // Rename preserves id & parent, enforces uniqueness & records audit
        $this->putJson("/api/departments/{$this->child->id}", [
            'name' => 'Operations',
            'name_ar' => 'العمليات',
            'name_en' => 'Operations',
            'reason' => 'Standardize department name',
        ], $headers)
            ->assertOk()
            ->assertJsonPath('data.id', $this->child->id)
            ->assertJsonPath('data.parent_id', $this->root->id)
            ->assertJsonPath('data.name', 'Operations');

        $this->assertTrue(AuditLog::where('action', 'department.renamed')->exists());
    }

    public function test_move_preview_shows_scope_impact_and_prevents_cycles(): void
    {
        $adminToken = $this->tokenFor(User::ROLE_ADMIN, 'admin1');
        $headers = ['Authorization' => 'Bearer '.$adminToken];

        $rootMember = User::factory()->create(['username' => '2001', 'department_id' => $this->root->id]);
        $destMember = User::factory()->create(['username' => '2002', 'department_id' => $this->adminDept->id]);
        User::factory()->create(['username' => '2003', 'department_id' => $this->child->id]);

        // Same parent refused
        $this->getJson("/api/departments/{$this->child->id}/move-preview?parent_id={$this->root->id}", $headers)
            ->assertUnprocessable();

        // Cycle (move parent under its own child) refused
        $this->getJson("/api/departments/{$this->root->id}/move-preview?parent_id={$this->child->id}", $headers)
            ->assertUnprocessable();

        // Preview move child -> adminDept
        $preview = $this->getJson("/api/departments/{$this->child->id}/move-preview?parent_id={$this->adminDept->id}", $headers)
            ->assertOk()
            ->json('data');

        $this->assertSame([$rootMember->id], array_column($preview['losing_access_users'], 'id'));
        $losingUsernames = array_column($preview['losing_access_users'], 'username');
        $gainingUsernames = array_column($preview['gaining_access_users'], 'username');
        $this->assertContains('2001', $losingUsernames);
        $this->assertContains('2002', $gainingUsernames);
        $this->assertNotContains('2003', $losingUsernames);

        // Execute move with reason
        $this->postJson("/api/departments/{$this->child->id}/move", [
            'parent_id' => $this->adminDept->id,
            'reason' => 'Realign admin team under Executive',
        ], $headers)->assertOk()->assertJsonPath('data.parent_id', $this->adminDept->id);

        $this->assertTrue(in_array($this->child->id, $destMember->fresh()->accessibleDepartmentIds(), true));
        $this->assertFalse(in_array($this->child->id, $rootMember->fresh()->accessibleDepartmentIds(), true));
        $this->assertTrue(AuditLog::where('action', 'department.moved')->exists());
    }

    public function test_archive_blockers_and_in_screen_resolution(): void
    {
        $adminToken = $this->tokenFor(User::ROLE_ADMIN, 'admin1');
        $headers = ['Authorization' => 'Bearer '.$adminToken];

        // Blocked while active sub-department exists
        $this->postJson("/api/departments/{$this->root->id}/archive", ['reason' => 'Try archiving root'], $headers)
            ->assertUnprocessable()
            ->assertJsonPath('code', 'has_active_sub_departments')
            ->assertJsonPath('blockers.0', 'الشؤون الإدارية');

        // Archive child leaf first
        $this->postJson("/api/departments/{$this->child->id}/archive", ['reason' => 'Archive child unit'], $headers)
            ->assertOk();

        // Add active user, active project, and in-review document to $this->root
        $member = User::factory()->create(['username' => '3001', 'department_id' => $this->root->id]);
        $project = Project::create([
            'name' => 'Root Project',
            'department_id' => $this->root->id,
            'owner_id' => $member->id,
            'confidentiality_level' => 'internal',
        ]);
        $doc = Document::create([
            'title' => 'Pending Policy Doc',
            'author_id' => $member->id,
            'department_id' => $this->root->id,
            'confidentiality_level' => 'internal',
            'status' => Document::STATUS_IN_REVIEW,
            'version_number' => 1,
            'content' => ['type' => 'doc', 'content' => []],
            'plain_text' => '',
        ]);

        // Archive blocked by users + work
        $this->postJson("/api/departments/{$this->root->id}/archive", ['reason' => 'Archive with blockers'], $headers)
            ->assertUnprocessable();

        $check = $this->getJson("/api/departments/{$this->root->id}/archive-check", $headers)->assertOk()->json('data');
        $this->assertFalse($check['can_archive']);
        $this->assertCount(1, $check['users']);
        $this->assertCount(1, $check['active_projects']);
        $this->assertCount(1, $check['in_review_documents']);

        // Resolve blockers in-screen
        $this->postJson("/api/departments/{$this->root->id}/resolve-blockers", [
            'action' => 'reassign_users',
            'target_department_id' => $this->adminDept->id,
            'reason' => 'Reassign members before archiving',
        ], $headers)->assertOk();

        $this->postJson("/api/departments/{$this->root->id}/resolve-blockers", [
            'action' => 'move_projects',
            'target_department_id' => $this->adminDept->id,
            'reason' => 'Move active project to Executive',
        ], $headers)->assertOk();

        $afterResolve = $this->postJson("/api/departments/{$this->root->id}/resolve-blockers", [
            'action' => 'return_documents_to_draft',
            'reason' => 'Return in-review document before archiving',
        ], $headers)->assertOk()->json('data');

        $this->assertTrue($afterResolve['can_archive']);
        $this->assertSame(Document::STATUS_DRAFT, $doc->fresh()->status);
        $this->assertSame($this->adminDept->id, $project->fresh()->department_id);
        $this->assertSame($this->adminDept->id, $member->fresh()->department_id);

        // Now archiving succeeds cleanly and second archive is refused
        $this->postJson("/api/departments/{$this->root->id}/archive", ['reason' => 'Department sunset'], $headers)
            ->assertOk()
            ->assertJsonPath('data.archived_at', fn ($v) => $v !== null);

        $this->postJson("/api/departments/{$this->root->id}/archive", ['reason' => 'Retry archive'], $headers)
            ->assertUnprocessable();
    }

    public function test_archived_department_rejected_for_parent_membership_and_new_work(): void
    {
        $adminToken = $this->tokenFor(User::ROLE_ADMIN, 'admin1');
        $headers = ['Authorization' => 'Bearer '.$adminToken];

        $this->postJson("/api/departments/{$this->child->id}/archive", ['reason' => 'Decommission'], $headers)->assertOk();

        // Rejected as parent of new department
        $this->postJson('/api/departments', [
            'name' => 'Sub under archived',
            'parent_id' => $this->child->id,
            'reason' => 'Invalid parent test',
        ], $headers)->assertUnprocessable();

        // Rejected as user membership target
        $this->postJson('/api/auth/accounts', [
            'username' => '4001',
            'full_name' => 'Archived Dept User',
            'phone' => '0500000001',
            'role' => User::ROLE_CONTRIBUTOR,
            'department_id' => $this->child->id,
            'clearance' => User::CLEARANCE_INTERNAL,
        ], $headers)->assertUnprocessable();

        // Rejected as project / active work destination
        $this->postJson('/api/projects', [
            'name' => 'Blocked Project',
            'department_id' => $this->child->id,
        ], $headers)->assertForbidden();
    }

    public function test_non_admin_with_empty_name_gets_forbidden_not_validation_error(): void
    {
        $contribToken = $this->tokenFor(User::ROLE_CONTRIBUTOR, 'deptcontrib1', $this->root);

        $this->postJson('/api/departments', ['name' => ''], ['Authorization' => 'Bearer '.$contribToken])
            ->assertForbidden();
    }
}
