<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\PasswordResetRequest;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Module 1 — offline password reset: username + full name + phone,
 * generic 202 always, 3 fails = 30-minute block, 6 fails = Disabled.
 */
class ResetRequestTest extends TestCase
{
    use RefreshDatabase;

    private Department $dept;
    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->dept = Department::factory()->create();
        $this->user = User::factory()->create([
            'username' => '1002',
            'full_name' => 'مساهم تجريبي',
            'phone' => '0500000002',
            'department_id' => $this->dept->id,
        ]);
    }

    private function submit(array $overrides = []): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('/api/auth/reset-requests', array_merge([
            'username' => '1002',
            'full_name' => 'مساهم تجريبي',
            'phone' => '0500000002',
        ], $overrides));
    }

    private function adminToken(): string
    {
        $admin = User::factory()->admin()->create(['username' => 'admin1', 'department_id' => $this->dept->id]);

        return $this->postJson('/api/auth/login', ['username' => 'admin1', 'password' => 'password123'])->json('token');
    }

    public function test_matching_request_creates_a_pending_request_and_returns_202(): void
    {
        $this->submit()->assertAccepted();

        $this->assertDatabaseHas('password_reset_requests', [
            'username' => '1002',
            'status' => PasswordResetRequest::STATUS_PENDING,
        ]);
    }

    public function test_wrong_phone_is_still_202_but_creates_no_request(): void
    {
        // Same generic answer as a matching request: nothing leaks.
        $this->submit(['phone' => '0500000000'])->assertAccepted();
        $this->submit(['full_name' => 'شخص آخر'])->assertAccepted();
        $this->submit(['username' => '9999'])->assertAccepted();

        $this->assertDatabaseCount('password_reset_requests', 0);
        $this->assertEquals(2, $this->user->fresh()->reset_failed_attempts);
    }

    public function test_three_failures_block_for_30_minutes_then_six_disable(): void
    {
        for ($i = 0; $i < 3; $i++) {
            $this->submit(['phone' => 'wrong'])->assertAccepted();
        }

        $user = $this->user->fresh();
        $this->assertNotNull($user->reset_blocked_until);
        $this->assertEquals(3, $user->reset_failed_attempts);

        // While blocked, further submissions are ignored (still 202).
        $this->submit(['phone' => 'wrong'])->assertAccepted();
        $this->assertEquals(3, $this->user->fresh()->reset_failed_attempts);

        // After the block expires, three more failures disable the account.
        for ($i = 0; $i < 3; $i++) {
            $this->travel(31)->minutes();
            $this->submit(['phone' => 'wrong'])->assertAccepted();
        }

        $user = $this->user->fresh();
        $this->assertEquals(6, $user->reset_failed_attempts);
        $this->assertEquals(User::STATUS_DISABLED, $user->status);
        $this->assertDatabaseHas('audit_logs', ['action' => 'user.blocked']);
    }

    public function test_matching_request_after_failures_clears_the_counter(): void
    {
        $this->submit(['phone' => 'wrong'])->assertAccepted();
        $this->assertEquals(1, $this->user->fresh()->reset_failed_attempts);

        $this->submit()->assertAccepted();
        $this->assertEquals(0, $this->user->fresh()->reset_failed_attempts);

        // One pending request per user: a second matching request adds none.
        $this->submit()->assertAccepted();
        $this->assertDatabaseCount('password_reset_requests', 1);
    }

    public function test_admin_can_list_approve_and_reject_requests(): void
    {
        $this->submit()->assertAccepted();
        $request = PasswordResetRequest::firstOrFail();
        $adminToken = $this->adminToken();

        $list = $this->getJson('/api/auth/reset-requests', ['Authorization' => 'Bearer '.$adminToken]);
        $list->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.username', '1002');

        // Approve: issues a one-time temporary password for that user.
        $approved = $this->postJson("/api/auth/reset-requests/{$request->id}/approve", [],
            ['Authorization' => 'Bearer '.$adminToken]);
        $approved->assertOk()->assertJsonStructure(['temporary_password']);

        $this->postJson('/api/auth/login', [
            'username' => '1002',
            'password' => $approved->json('temporary_password'),
        ])->assertOk();
        $this->assertEquals(PasswordResetRequest::STATUS_APPROVED, $request->fresh()->status);

        // Approving twice is refused.
        $this->postJson("/api/auth/reset-requests/{$request->id}/approve", [],
            ['Authorization' => 'Bearer '.$adminToken])->assertUnprocessable();

        // Reject: a second request can be rejected.
        $this->submit()->assertAccepted();
        $second = PasswordResetRequest::where('status', PasswordResetRequest::STATUS_PENDING)->firstOrFail();
        $this->postJson("/api/auth/reset-requests/{$second->id}/reject", [],
            ['Authorization' => 'Bearer '.$adminToken])->assertOk();
        $this->assertEquals(PasswordResetRequest::STATUS_REJECTED, $second->fresh()->status);
    }

    public function test_reset_request_list_is_admin_only(): void
    {
        $token = $this->postJson('/api/auth/login', ['username' => '1002', 'password' => 'password123'])->json('token');

        $this->getJson('/api/auth/reset-requests', ['Authorization' => 'Bearer '.$token])->assertForbidden();
    }
}
