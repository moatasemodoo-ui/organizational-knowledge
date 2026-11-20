<?php

namespace Tests\Feature;

use App\Models\Notification;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;

/**
 * Module 9 (minimal, Phase 3) — in-system notifications: my list with
 * the unread count, mark one read, mark all read, and nobody can touch
 * another user's notifications.
 */
class NotificationTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;

    private User $user;
    private User $other;

    protected function setUp(): void
    {
        parent::setUp();

        $this->user = User::factory()->create(['password' => 'password123']);
        $this->other = User::factory()->create(['password' => 'password123']);

        Notification::create([
            'user_id' => $this->user->id,
            'type' => Notification::TYPE_DOCUMENT_FOR_REVIEW,
            'title' => 'مستند بانتظار المراجعة',
            'body' => 'نص الإشعار',
            'data' => ['document_id' => 1],
        ]);
        Notification::create([
            'user_id' => $this->user->id,
            'type' => Notification::TYPE_HANDOVER_RECEIVED,
            'title' => 'استلمت عناصر',
            'read_at' => now(),
        ]);
    }

    public function test_list_shows_only_mine_with_unread_count(): void
    {
        $this->asUser($this->user);
        $response = $this->getJson('/api/notifications')->assertOk();
        $response->assertJsonCount(2, 'data')->assertJsonPath('unread_count', 1);
        // Newest first.
        $this->assertSame(Notification::TYPE_HANDOVER_RECEIVED, $response->json('data.0.type'));
    }

    public function test_mark_one_read_and_all_read(): void
    {
        $unread = Notification::where('user_id', $this->user->id)->whereNull('read_at')->first();

        $this->asUser($this->user);
        $this->postJson("/api/notifications/{$unread->id}/read")->assertOk()
            ->assertJsonPath('data.read_at', fn ($v) => $v !== null);
        $this->getJson('/api/notifications')->assertJsonPath('unread_count', 0);

        // A fresh unread one, cleared by read-all.
        Notification::create([
            'user_id' => $this->user->id,
            'type' => Notification::TYPE_DOCUMENT_APPROVED,
            'title' => 'اعتماد',
        ]);
        $this->postJson('/api/notifications/read-all')->assertOk();
        $this->getJson('/api/notifications')->assertJsonPath('unread_count', 0);
    }

    public function test_cannot_read_another_users_notification(): void
    {
        $mine = Notification::where('user_id', $this->user->id)->first();

        $this->asUser($this->other);
        $this->postJson("/api/notifications/{$mine->id}/read")->assertNotFound();
        $this->getJson('/api/notifications')->assertOk()->assertJsonCount(0, 'data');
    }
}
