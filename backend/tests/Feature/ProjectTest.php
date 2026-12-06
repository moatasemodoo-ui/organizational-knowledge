<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;

/**
 * Projects (minimal, Phase 2): creation is gated by the
 * manage_projects capability; Admin / Knowledge Manager always may.
 */
class ProjectTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;

    private Department $dept;

    protected function setUp(): void
    {
        parent::setUp();
        $this->dept = Department::factory()->create();
    }

    private function user(string $role, array $capabilities = []): User
    {
        $user = User::factory()->create([
            'role' => $role,
            'department_id' => $this->dept->id,
            'password' => 'password123',
        ]);
        foreach ($capabilities as $capability) {
            $user->capabilities()->create(['capability' => $capability]);
        }

        return $user;
    }

    public function test_contributor_without_capability_cannot_create_project(): void
    {
        $this->asUser($this->user(User::ROLE_CONTRIBUTOR));
        $this->postJson('/api/projects', ['name' => 'مشروع', 'department_id' => $this->dept->id])
            ->assertForbidden();
    }

    public function test_contributor_with_capability_creates_and_archives_project(): void
    {
        $this->asUser($this->user(User::ROLE_CONTRIBUTOR, [User::CAPABILITY_MANAGE_PROJECTS]));
        $id = $this->postJson('/api/projects', ['name' => 'مشروع الأرشيف', 'department_id' => $this->dept->id])
            ->assertCreated()->json('data.id');

        $this->getJson('/api/projects')->assertJsonCount(1, 'data');
        $this->postJson("/api/projects/{$id}/archive")->assertOk()
            ->assertJsonPath('data.archived_at', fn ($v) => $v !== null);
        $this->getJson('/api/projects')->assertJsonCount(0, 'data');
        $this->getJson('/api/projects?archived=1')->assertJsonCount(1, 'data');
    }

    public function test_knowledge_manager_creates_project_without_capability(): void
    {
        $this->asUser($this->user(User::ROLE_KNOWLEDGE_MANAGER));
        $this->postJson('/api/projects', ['name' => 'مشروع المعرفة', 'department_id' => $this->dept->id])
            ->assertCreated();
    }

    public function test_project_crud_and_department_conflict_guard(): void
    {
        $subDept = Department::factory()->create(['name' => 'قسم فرعي', 'parent_id' => $this->dept->id]);
        $outsideDept = Department::factory()->create(['name' => 'قسم خارجي']);
        $km = $this->user(User::ROLE_KNOWLEDGE_MANAGER);
        $this->asUser($km);

        $created = $this->postJson('/api/projects', [
            'name' => 'مشروع متكامل',
            'description' => 'وصف المشروع',
            'department_id' => $this->dept->id,
            'confidentiality_level' => User::CLEARANCE_INTERNAL,
        ])->assertCreated()->json('data');

        $id = $created['id'];
        $this->assertSame('وصف المشروع', $created['description']);
        $this->assertSame('active', $created['status']);

        // View detail includes linked notes authorized for caller.
        $note = \App\Models\Note::factory()->create([
            'department_id' => $this->dept->id,
            'owner_id' => $km->id,
            'project_id' => $id,
            'title' => 'ملاحظة ضمن المشروع',
        ]);

        $this->getJson("/api/projects/{$id}")
            ->assertOk()
            ->assertJsonPath('data.notes.0.id', $note->id);

        // Moving to an out-of-scope department is forbidden (DOA-01).
        $this->putJson("/api/projects/{$id}", [
            'name' => 'مشروع محدث',
            'department_id' => $outsideDept->id,
        ])->assertForbidden();

        // Moving to an authorized department while an associated note stays in old dept is blocked (PR-01.10).
        $this->putJson("/api/projects/{$id}", [
            'name' => 'مشروع محدث',
            'department_id' => $subDept->id,
        ])->assertUnprocessable()->assertJsonPath('code', 'department_conflict');

        // Updating name/description succeeds and records audit.
        $this->putJson("/api/projects/{$id}", [
            'name' => 'مشروع محدث',
            'description' => 'وصف معدل',
        ])->assertOk()->assertJsonPath('data.name', 'مشروع محدث');

        // Archive with reason makes project read-only (PR-01.15-16).
        $this->postJson("/api/projects/{$id}/archive", ['reason' => 'انتهاء المرحلة'])
            ->assertOk()
            ->assertJsonPath('data.status', 'archived');
        $this->putJson("/api/projects/{$id}", ['name' => 'تعديل بعد الأرشفة'])
            ->assertUnprocessable()
            ->assertJsonPath('code', 'project_archived');

        // Delete removes project and clears link via nullOnDelete.
        $this->deleteJson("/api/projects/{$id}")->assertNoContent();
        $this->assertNull($note->fresh()->project_id);
        $this->assertDatabaseHas('audit_logs', ['action' => 'project.deleted', 'item_id' => $id]);
    }
}
