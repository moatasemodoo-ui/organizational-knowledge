<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Module 1 — departments: tree, create, archive with blockers. */
class DepartmentTest extends TestCase
{
    use RefreshDatabase;

    private Department $root;
    private Department $child;

    protected function setUp(): void
    {
        parent::setUp();
        $this->root = Department::factory()->create(['name' => 'الإدارة العامة']);
        $this->child = Department::factory()->create(['name' => 'الشؤون الإدارية', 'parent_id' => $this->root->id]);
    }

    private function tokenFor(string $role, string $username): string
    {
        User::factory()->create([
            'username' => $username,
            'role' => $role,
            'department_id' => $this->root->id,
        ]);

        return $this->postJson('/api/auth/login', ['username' => $username, 'password' => 'password123'])->json('token');
    }

    public function test_tree_returns_nested_children(): void
    {
        $token = $this->tokenFor(User::ROLE_VIEWER, '1003');

        $response = $this->getJson('/api/departments', ['Authorization' => 'Bearer '.$token]);
        $response->assertOk()
            ->assertJsonPath('data.0.name', 'الإدارة العامة')
            ->assertJsonPath('data.0.children.0.name', 'الشؤون الإدارية');
    }

    public function test_create_is_admin_or_km_only(): void
    {
        $kmToken = $this->tokenFor(User::ROLE_KNOWLEDGE_MANAGER, '1001');
        $this->postJson('/api/departments', ['name' => 'تقنية المعلومات', 'parent_id' => $this->root->id],
            ['Authorization' => 'Bearer '.$kmToken])->assertCreated();

        $viewerToken = $this->tokenFor(User::ROLE_VIEWER, '1003');
        $this->postJson('/api/departments', ['name' => 'ممنوع'],
            ['Authorization' => 'Bearer '.$viewerToken])->assertForbidden();
    }

    public function test_archive_blocked_while_active_sub_departments_exist(): void
    {
        $token = $this->tokenFor(User::ROLE_ADMIN, 'admin1');

        $response = $this->postJson("/api/departments/{$this->root->id}/archive", [],
            ['Authorization' => 'Bearer '.$token]);

        $response->assertUnprocessable()
            ->assertJsonPath('code', 'has_active_sub_departments')
            ->assertJsonPath('blockers.0', 'الشؤون الإدارية');

        // Archive the child first, then the parent archives cleanly.
        $this->postJson("/api/departments/{$this->child->id}/archive", [],
            ['Authorization' => 'Bearer '.$token])->assertOk();
        $this->postJson("/api/departments/{$this->root->id}/archive", [],
            ['Authorization' => 'Bearer '.$token])->assertOk()
            ->assertJsonPath('data.archived_at', fn ($value) => $value !== null);

        // Archiving twice is refused.
        $this->postJson("/api/departments/{$this->root->id}/archive", [],
            ['Authorization' => 'Bearer '.$token])->assertUnprocessable();
    }

    public function test_archive_is_admin_or_km_only(): void
    {
        $viewerToken = $this->tokenFor(User::ROLE_VIEWER, '1003');

        $this->postJson("/api/departments/{$this->child->id}/archive", [],
            ['Authorization' => 'Bearer '.$viewerToken])->assertForbidden();
    }
}
