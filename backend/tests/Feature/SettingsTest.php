<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;

/**
 * Module 11 — settings are Admin-only, come in 5 sections, and the
 * numbers are WIRED: files_max_mb really limits uploads and
 * password_min_length really limits password changes.
 */
class SettingsTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;

    private User $admin;
    private User $contributor;
    private Department $dept;

    protected function setUp(): void
    {
        parent::setUp();

        $this->dept = Department::factory()->create();
        $this->admin = User::factory()->admin()->create(['department_id' => $this->dept->id]);
        $this->contributor = User::factory()->create([
            'department_id' => $this->dept->id, 'password' => 'password123',
        ]);
    }

    public function test_only_admin_may_read_or_change_settings(): void
    {
        $this->asUser($this->contributor);
        $this->getJson('/api/settings')->assertForbidden();
        $this->putJson('/api/settings', [
            'section' => 'content', 'values' => ['files_max_mb' => 5],
        ])->assertForbidden();
        $this->getJson('/api/settings/backups')->assertForbidden();
    }

    public function test_get_returns_the_five_sections_with_defaults(): void
    {
        $this->asUser($this->admin);
        $data = $this->getJson('/api/settings')->assertOk()->json('data');

        $this->assertSame(100, $data['content']['files_max_mb']);
        $this->assertSame(30, $data['content']['trash_days']);
        $this->assertSame(8, $data['security']['password_min_length']);
        $this->assertSame(5, $data['security']['login_max_attempts']);
        $this->assertSame(15, $data['security']['login_lock_minutes']);
        $this->assertSame(3, $data['security']['reset_temp_block_attempts']);
        $this->assertSame(6, $data['security']['reset_permanent_block_attempts']);
        $this->assertSame(5, $data['security']['max_sessions']);
        $this->assertSame('ar', $data['organization']['default_language']);
        $this->assertArrayHasKey('total', $data['departments']);
        $this->assertArrayHasKey('count', $data['backup']);
        $this->assertSame(7, $data['security_fixed']['temp_password_validity_days']);
        $this->assertSame(5, $data['security_fixed']['audit_retention_years']);
    }

    public function test_files_max_mb_setting_really_limits_uploads(): void
    {
        $this->asUser($this->admin);
        $this->putJson('/api/settings', [
            'section' => 'content', 'values' => ['files_max_mb' => 1], 'reason' => 'Limit upload size during incident',
        ])->assertOk()->assertJsonPath('data.files_max_mb', 1);

        // A 2 MB upload is now refused by validation…
        $this->asUser($this->contributor);
        $big = UploadedFile::fake()->create('big.txt', 2 * 1024, 'text/plain');
        $this->postJson('/api/files', [
            'file' => $big, 'department_id' => $this->dept->id,
        ])->assertStatus(422);

        // …and restoring the default lets it through again (scan off in
        // this test env path: the file lands in "checking" or better —
        // what matters is that validation passed).
        $this->asUser($this->admin);
        $this->putJson('/api/settings', [
            'section' => 'content', 'values' => ['files_max_mb' => 100], 'reason' => 'Restore default upload limit',
        ])->assertOk();

        $this->asUser($this->contributor);
        $response = $this->postJson('/api/files', [
            'file' => UploadedFile::fake()->create('big.txt', 2 * 1024, 'text/plain'),
            'department_id' => $this->dept->id,
        ]);
        $this->assertNotSame(422, $response->status(), 'Upload should pass validation at 100 MB');
    }

    public function test_password_min_length_setting_really_applies(): void
    {
        $this->asUser($this->admin);
        $this->putJson('/api/settings', [
            'section' => 'security', 'values' => ['password_min_length' => 10], 'reason' => 'Strengthen password policy',
        ])->assertOk()->assertJsonPath('data.password_min_length', 10);

        // 8 characters is no longer enough.
        $this->asUser($this->contributor);
        $this->postJson('/api/auth/change-password', [
            'current_password' => 'password123',
            'new_password' => 'abcd1234',
        ])->assertStatus(422);

        // 10 characters works.
        $this->postJson('/api/auth/change-password', [
            'current_password' => 'password123',
            'new_password' => 'abcd123456',
        ])->assertStatus(204);

        // Back to the default: 8 is fine again.
        $this->asUser($this->admin);
        $this->putJson('/api/settings', [
            'section' => 'security', 'values' => ['password_min_length' => 8], 'reason' => 'Restore standard password policy',
        ])->assertOk();
    }

    public function test_invalid_settings_are_rejected(): void
    {
        $this->asUser($this->admin);
        $this->putJson('/api/settings', [
            'section' => 'security', 'values' => ['password_min_length' => 4], 'reason' => 'Testing invalid min length',
        ])->assertStatus(422);
        $this->putJson('/api/settings', [
            'section' => 'security', 'values' => ['reset_temp_block_attempts' => 9], 'reason' => 'Testing invalid reset threshold',
        ])->assertStatus(422); // permanent (6) must stay above temporary
        $this->putJson('/api/settings', [
            'section' => 'unknown', 'values' => ['x' => 1], 'reason' => 'Testing invalid section',
        ])->assertStatus(422);
        $this->putJson('/api/settings', [
            'section' => 'content', 'values' => ['smtp_host' => 'x'], 'reason' => 'Testing unknown key',
        ])->assertStatus(422); // no email settings exist, ever
    }

    public function test_settings_require_reason_reject_atomically_and_audit_outcomes(): void
    {
        $this->asUser($this->admin);

        // Whitespace-only or missing reason is rejected and preserves settings.
        $this->putJson('/api/settings', [
            'section' => 'content', 'values' => ['files_max_mb' => 25], 'reason' => '   ',
        ])->assertStatus(422)->assertJsonPath('code', 'reason_required');

        $this->putJson('/api/settings', [
            'section' => 'content', 'values' => ['files_max_mb' => 25], 'reason' => str_repeat('x', 501),
        ])->assertStatus(422);

        // Atomic validation: valid files_max_mb + invalid trash_days rejects the whole request.
        $this->putJson('/api/settings', [
            'section' => 'content',
            'values' => ['files_max_mb' => 25, 'trash_days' => 99999],
            'reason' => 'Partial invalid update test',
        ])->assertStatus(422);

        $current = $this->getJson('/api/settings')->assertOk()->json('data.content');
        $this->assertSame(100, $current['files_max_mb']);
        $this->assertSame(30, $current['trash_days']);

        $this->assertDatabaseHas('audit_logs', ['action' => 'settings.rejected']);

        // Valid change records success audit with reason.
        $this->putJson('/api/settings', [
            'section' => 'content',
            'values' => ['files_max_mb' => 40],
            'reason' => 'Quarterly storage alignment',
        ])->assertOk();

        $this->assertDatabaseHas('audit_logs', ['action' => 'settings.updated']);
    }

    public function test_logo_upload_sets_the_organization_logo(): void
    {
        Storage::fake('local');
        $this->asUser($this->admin);

        $this->postJson('/api/settings/logo', [
            'logo' => UploadedFile::fake()->image('logo.png', 64, 64),
        ])->assertStatus(422);

        $response = $this->postJson('/api/settings/logo', [
            'logo' => UploadedFile::fake()->image('logo.png', 64, 64),
            'reason' => 'Upload official brand mark',
        ])->assertOk();

        $path = $response->json('data.path');
        $this->assertStringStartsWith('logos/', $path);
        Storage::disk('local')->assertExists($path);
        $this->getJson('/api/settings')
            ->assertJsonPath('data.organization.org_logo_path', $path);
        $this->assertDatabaseHas('audit_logs', ['action' => 'settings.logo_updated']);
    }
}
