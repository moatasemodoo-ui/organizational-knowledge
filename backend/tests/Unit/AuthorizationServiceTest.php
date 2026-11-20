<?php

namespace Tests\Unit;

use App\Models\Department;
use App\Models\User;
use App\Services\AuthorizationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * The real can() rule (Module 1): role/capability + department
 * (+ active sub-departments) + clearance + item state. Deny by default.
 * Uses the database because department scope is resolved from the tree.
 */
class AuthorizationServiceTest extends TestCase
{
    use RefreshDatabase;

    private AuthorizationService $service;

    private Department $root;
    private Department $child;
    private Department $other;

    protected function setUp(): void
    {
        parent::setUp();

        $this->service = new AuthorizationService();
        $this->root = Department::factory()->create(['name' => 'Root']);
        $this->child = Department::factory()->create(['name' => 'Child', 'parent_id' => $this->root->id]);
        $this->other = Department::factory()->create(['name' => 'Other']);
    }

    private function user(array $overrides = []): User
    {
        return User::factory()->create(array_merge([
            'department_id' => $this->root->id,
            'clearance' => User::CLEARANCE_INTERNAL,
        ], $overrides));
    }

    private function item(array $overrides = []): array
    {
        return array_merge([
            'department_id' => $this->root->id,
            'confidentiality_level' => 'internal',
            'status' => 'draft',
        ], $overrides);
    }

    public function test_deny_by_default_for_guest(): void
    {
        $this->assertFalse($this->service->can(null, 'notes.create'));
    }

    public function test_deny_by_default_for_unknown_action(): void
    {
        $this->assertFalse($this->service->can($this->user(), 'something.made_up'));
    }

    public function test_non_active_user_is_denied_everything(): void
    {
        $disabled = $this->user(['status' => User::STATUS_DISABLED]);

        $this->assertFalse($this->service->can($disabled, 'notes.read'));
    }

    public function test_admin_only_actions_reject_knowledge_manager(): void
    {
        $km = $this->user(['role' => User::ROLE_KNOWLEDGE_MANAGER]);

        $this->assertFalse($this->service->can($km, 'users.manage'));
        $this->assertTrue($this->service->can($this->user(['role' => User::ROLE_ADMIN]), 'users.manage'));
    }

    public function test_viewer_cannot_create_but_can_read(): void
    {
        $viewer = $this->user(['role' => User::ROLE_VIEWER, 'clearance' => User::CLEARANCE_PUBLIC]);

        $this->assertFalse($this->service->can($viewer, 'notes.create'));
        $this->assertTrue($this->service->can($viewer, 'notes.read', $this->item([
            'confidentiality_level' => 'public',
        ])));
    }

    public function test_contributor_can_create_notes(): void
    {
        $this->assertTrue($this->service->can($this->user(), 'notes.create'));
    }

    public function test_department_scope_includes_active_sub_departments(): void
    {
        $user = $this->user(); // member of Root

        $this->assertTrue($this->service->can($user, 'notes.read', $this->item([
            'department_id' => $this->child->id,
        ])));
    }

    public function test_department_scope_excludes_other_departments(): void
    {
        $user = $this->user();

        $this->assertFalse($this->service->can($user, 'notes.read', $this->item([
            'department_id' => $this->other->id,
        ])));
    }

    public function test_clearance_must_cover_the_item_level(): void
    {
        $user = $this->user(['clearance' => User::CLEARANCE_INTERNAL]);

        $this->assertFalse($this->service->can($user, 'notes.read', $this->item([
            'confidentiality_level' => 'confidential',
        ])));
        $this->assertTrue($this->service->can($user, 'notes.read', $this->item([
            'confidentiality_level' => 'public',
        ])));
    }

    public function test_review_needs_the_review_capability(): void
    {
        $reviewer = $this->user();
        $reviewer->capabilities()->create(['capability' => User::CAPABILITY_REVIEW]);

        $doc = $this->item(['status' => 'in_review']);

        $this->assertTrue($this->service->can($reviewer, 'documents.review', $doc));
        $this->assertFalse($this->service->can($this->user(), 'documents.review', $doc));
    }

    public function test_review_only_while_in_review(): void
    {
        $reviewer = $this->user();
        $reviewer->capabilities()->create(['capability' => User::CAPABILITY_REVIEW]);

        $this->assertFalse($this->service->can($reviewer, 'documents.review', $this->item(['status' => 'draft'])));
    }

    public function test_project_manager_is_contributor_plus_capability(): void
    {
        $plain = $this->user();
        $manager = $this->user();
        $manager->capabilities()->create(['capability' => User::CAPABILITY_MANAGE_PROJECTS]);

        $this->assertFalse($this->service->can($plain, 'projects.manage'));
        $this->assertTrue($this->service->can($manager, 'projects.manage'));
    }

    public function test_archived_department_is_read_only_for_its_members(): void
    {
        $user = $this->user(['department_id' => $this->child->id]);
        $this->child->update(['archived_at' => now()]);

        $item = $this->item(['department_id' => $this->child->id, 'status' => 'draft']);

        $this->assertTrue($this->service->can($user, 'notes.read', $item));
        $this->assertFalse($this->service->can($user, 'notes.update', $item));
    }

    public function test_archived_item_is_read_only(): void
    {
        $user = $this->user();

        $this->assertTrue($this->service->can($user, 'notes.read', $this->item(['status' => 'archived'])));
        $this->assertFalse($this->service->can($user, 'notes.update', $this->item(['status' => 'archived'])));
    }

    public function test_approved_document_cannot_be_edited_directly(): void
    {
        $user = $this->user();

        $this->assertFalse($this->service->can($user, 'documents.update', $this->item(['status' => 'approved'])));
        $this->assertTrue($this->service->can($user, 'documents.update', $this->item(['status' => 'draft'])));
    }
}
