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
}
