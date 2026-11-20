<?php

namespace Tests\Feature;

use App\Models\Notification;
use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;

/**
 * Module 9 completed (Phase 5) — the six notification types, the two
 * new wirings (password-reset request → admins, project archived →
 * owner), and mute preferences with the mandatory pair protected.
 */
class NotificationCentreTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;

    private User $admin;
    private User $employee;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->admin()->create([
            'username' => 'admin1', 'password' => 'password123',
        ]);
        $this->employee = User::factory()->create([
            'username' => '7001', 'full_name' => 'موظف تجريبي', 'phone' => '0500000007',
            'password' => 'password123',
        ]);
    }

    public function test_reset_request_notifies_all_admins(): void
    {
        // Public endpoint — no token needed.
        $this->postJson('/api/auth/reset-requests', [
            'username' => '7001',
            'full_name' => 'موظف تجريبي',
            'phone' => '0500000007',
        ])->assertStatus(202);

        $note = Notification::where('user_id', $this->admin->id)
            ->where('type', Notification::TYPE_PASSWORD_RESET_REQUESTED)
            ->first();
        $this->assertNotNull($note, 'Admin should be notified of the pending reset request');
        $this->assertSame('7001', $note->data['username'] ?? null);

        // The employee themself gets nothing.
        $this->assertSame(0, Notification::where('user_id', $this->employee->id)->count());
    }

    public function test_project_archive_notifies_the_owner(): void
    {
        $manager = User::factory()->knowledgeManager()->create([
            'department_id' => $this->employee->department_id,
        ]);
        $project = Project::create([
            'name' => 'مشروع الأرشفة',
            'department_id' => $this->employee->department_id,
            'owner_id' => $this->employee->id,
        ]);

        $this->asUser($manager);
        $this->postJson("/api/projects/{$project->id}/archive")->assertOk();

        $this->assertSame(
            1,
            Notification::where('user_id', $this->employee->id)
                ->where('type', Notification::TYPE_PROJECT_ARCHIVED)
                ->count()
        );
    }

    public function test_muting_a_mutable_type_stops_its_notifications(): void
    {
        $this->asUser($this->admin);
        $this->putJson('/api/me/notification-preferences', [
            'preferences' => [Notification::TYPE_PASSWORD_RESET_REQUESTED => true],
        ])->assertOk()
            ->assertJsonFragment(['type' => Notification::TYPE_PASSWORD_RESET_REQUESTED, 'muted' => true, 'mandatory' => false]);

        // The reset flow still works, but the muted admin is not notified.
        $this->postJson('/api/auth/reset-requests', [
            'username' => '7001',
            'full_name' => 'موظف تجريبي',
            'phone' => '0500000007',
        ])->assertStatus(202);

        $this->assertSame(
            0,
            Notification::where('user_id', $this->admin->id)
                ->where('type', Notification::TYPE_PASSWORD_RESET_REQUESTED)
                ->count()
        );
    }

    public function test_mandatory_types_cannot_be_muted_and_still_arrive(): void
    {
        $this->asUser($this->employee);
        $this->putJson('/api/me/notification-preferences', [
            'preferences' => [Notification::TYPE_DOCUMENT_FOR_REVIEW => true],
        ])->assertStatus(422)->assertJsonPath('code', 'mandatory_notification');

        $this->putJson('/api/me/notification-preferences', [
            'preferences' => [Notification::TYPE_HANDOVER_RECEIVED => true],
        ])->assertStatus(422);

        // Even with a (forged) preference row, delivery ignores it.
        $this->employee->notificationPreferences()->create([
            'type' => Notification::TYPE_HANDOVER_RECEIVED, 'muted' => true,
        ]);
        app(\App\Services\NotificationService::class)->notify(
            $this->employee, Notification::TYPE_HANDOVER_RECEIVED, 'استلمت عناصر',
        );
        $this->assertSame(
            1,
            Notification::where('user_id', $this->employee->id)
                ->where('type', Notification::TYPE_HANDOVER_RECEIVED)
                ->count()
        );
    }

    public function test_preferences_sheet_lists_every_type_with_mandatory_flags(): void
    {
        $this->asUser($this->employee);
        $response = $this->getJson('/api/me/notification-preferences')->assertOk();
        $types = collect($response->json('data'));

        $this->assertSame(count(Notification::TYPES), $types->count());
        $this->assertTrue($types->firstWhere('type', Notification::TYPE_DOCUMENT_FOR_REVIEW)['mandatory']);
        $this->assertTrue($types->firstWhere('type', Notification::TYPE_HANDOVER_RECEIVED)['mandatory']);
        $this->assertFalse($types->firstWhere('type', Notification::TYPE_DOCUMENT_APPROVED)['mandatory']);
    }
}
