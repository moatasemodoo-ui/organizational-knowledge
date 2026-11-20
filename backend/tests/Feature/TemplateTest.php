<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Template;
use App\Models\User;
use Database\Seeders\TemplateSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;

/**
 * Module 2 — Templates: 8 built-in seeded; definitions are data;
 * KM/Admin manage (edit = new version), everyone may suggest.
 */
class TemplateTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;

    private User $km;
    private User $contributor;
    private User $viewer;

    protected function setUp(): void
    {
        parent::setUp();
        $dept = Department::factory()->create();
        $this->km = User::factory()->create(['role' => User::ROLE_KNOWLEDGE_MANAGER, 'department_id' => $dept->id, 'password' => 'password123']);
        $this->contributor = User::factory()->create(['role' => User::ROLE_CONTRIBUTOR, 'department_id' => $dept->id, 'password' => 'password123']);
        $this->viewer = User::factory()->create(['role' => User::ROLE_VIEWER, 'department_id' => $dept->id, 'password' => 'password123']);
    }

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'key' => 'weekly-report',
            'name' => 'تقرير أسبوعي',
            'description' => 'تقرير أسبوعي للقسم',
            'fields' => [
                ['name' => 'summary', 'label' => 'الملخص', 'type' => 'textarea', 'required' => true],
            ],
            'structure' => ['type' => 'doc', 'content' => [
                ['type' => 'heading', 'attrs' => ['level' => 1], 'content' => [['type' => 'text', 'text' => '{title}']]],
                ['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => '{field:summary}']]],
            ]],
        ], $overrides);
    }

    public function test_eight_builtin_templates_are_seeded(): void
    {
        $this->seed(TemplateSeeder::class);
        $this->assertSame(8, Template::count());

        $this->asUser($this->viewer);
        $this->getJson('/api/templates')->assertOk()->assertJsonCount(8, 'data');
    }

    public function test_km_creates_template_contributor_cannot(): void
    {
        $this->asUser($this->contributor);
        $this->postJson('/api/templates', $this->payload())->assertForbidden();

        $this->asUser($this->km);
        $this->postJson('/api/templates', $this->payload())->assertCreated()
            ->assertJsonPath('data.version', 1);
    }

    public function test_unknown_placeholder_is_rejected(): void
    {
        $this->asUser($this->km);
        $payload = $this->payload();
        $payload['structure']['content'][1]['content'][0]['text'] = '{manager_name}';
        $this->postJson('/api/templates', $payload)->assertUnprocessable();
    }

    public function test_edit_creates_a_new_version_and_keeps_history(): void
    {
        $this->asUser($this->km);
        $id = $this->postJson('/api/templates', $this->payload())->json('data.id');

        $this->putJson("/api/templates/{$id}", ['name' => 'تقرير أسبوعي محدّث'])
            ->assertOk()->assertJsonPath('data.version', 2);

        $template = Template::find($id);
        $this->assertSame(1, $template->versions()->count());
        $this->assertSame('تقرير أسبوعي', $template->versions()->first()->name);

        $this->getJson("/api/templates/{$id}/versions")->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_retired_template_disappears_for_regular_users(): void
    {
        $this->asUser($this->km);
        $id = $this->postJson('/api/templates', $this->payload())->json('data.id');
        $this->postJson("/api/templates/{$id}/retire")->assertOk();

        $this->asUser($this->viewer);
        $this->getJson('/api/templates')->assertJsonCount(0, 'data');
        $this->getJson("/api/templates/{$id}")->assertNotFound();
    }

    public function test_any_user_can_suggest_and_only_managers_see_suggestions(): void
    {
        $this->asUser($this->viewer);
        $this->postJson('/api/template-suggestions', ['name' => 'قالب مقترح', 'description' => 'لأنه مفيد'])
            ->assertCreated();

        $this->getJson('/api/template-suggestions')->assertForbidden();

        $this->asUser($this->km);
        $this->getJson('/api/template-suggestions')->assertOk()->assertJsonCount(1, 'data');
    }
}
