<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Department;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Module 1 — username-only auth: login, lockout, sessions, temporary
 * passwords, forced change, provisioning, block/unblock.
 */
class AuthTest extends TestCase
{
    use RefreshDatabase;

    private Department $dept;

    protected function setUp(): void
    {
        parent::setUp();
        $this->dept = Department::factory()->create();
    }

    private function makeUser(array $overrides = []): User
    {
        return User::factory()->create(array_merge([
            'department_id' => $this->dept->id,
            'password' => 'password123',
        ], $overrides));
    }

    private function login(string $username, string $password = 'password123'): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('/api/auth/login', ['username' => $username, 'password' => $password]);
    }

    private function adminToken(): string
    {
        $admin = $this->makeUser(['username' => 'admin1', 'role' => User::ROLE_ADMIN]);

        return $this->login('admin1')->json('token');
    }

    public function test_login_success_returns_token_and_user(): void
    {
        $user = $this->makeUser(['username' => '1001']);

        $response = $this->login('1001');

        $response->assertOk()
            ->assertJsonStructure(['token', 'user' => ['id', 'username', 'full_name', 'role', 'capabilities', 'clearance', 'status']])
            ->assertJsonPath('user.username', '1001');

        $this->assertDatabaseHas('audit_logs', ['action' => 'login.success', 'actor_id' => $user->id]);
    }

    public function test_login_with_wrong_password_is_401_and_never_says_which_field(): void
    {
        $this->makeUser(['username' => '1001']);

        $this->login('1001', 'wrong-password')->assertUnauthorized()->assertJsonPath('code', 'invalid_credentials');
        $this->login('nobody', 'wrong-password')->assertUnauthorized()->assertJsonPath('code', 'invalid_credentials');
    }

    public function test_five_failed_logins_lock_the_account_for_15_minutes(): void
    {
        $this->makeUser(['username' => '1001']);

        for ($i = 0; $i < 5; $i++) {
            $this->login('1001', 'wrong-password')->assertUnauthorized();
        }

        // Even the right password returns the identical generic 401 while locked (UA-02.4 / UA-02.7).
        $wrongRes = $this->login('1001', 'wrong-password')->assertUnauthorized();
        $lockedRes = $this->login('1001')
            ->assertUnauthorized()
            ->assertJsonPath('code', 'invalid_credentials')
            ->assertJsonPath('message', 'Incorrect username or password.')
            ->assertJsonMissingPath('locked_until');

        $this->assertSame($wrongRes->json('code'), $lockedRes->json('code'));
        $this->assertSame($wrongRes->json('message'), $lockedRes->json('message'));

        $this->assertDatabaseHas('audit_logs', ['action' => 'login.locked']);
        $this->assertDatabaseHas('users', ['username' => '1001', 'status' => User::STATUS_LOCKED]);

        // After the lock expires the account works again.
        $this->travel(16)->minutes();
        $this->login('1001')->assertOk();
    }

    public function test_sixth_session_revokes_the_oldest_token(): void
    {
        $this->makeUser(['username' => '1001']);

        $tokens = [];
        for ($i = 0; $i < 6; $i++) {
            $tokens[] = $this->login('1001')->json('token');
        }

        // The first token is dead; the newest still works.
        $this->getJson('/api/auth/me', ['Authorization' => 'Bearer '.$tokens[0]])->assertUnauthorized();
        $this->getJson('/api/auth/me', ['Authorization' => 'Bearer '.$tokens[5]])->assertOk();
    }

    public function test_me_requires_a_token(): void
    {
        $this->getJson('/api/auth/me')->assertUnauthorized();

        $this->makeUser(['username' => '1001']);
        $token = $this->login('1001')->json('token');

        $this->getJson('/api/auth/me', ['Authorization' => 'Bearer '.$token])
            ->assertOk()
            ->assertJsonPath('username', '1001');
    }

    public function test_logout_revokes_the_current_token(): void
    {
        $this->makeUser(['username' => '1001']);
        $token = $this->login('1001')->json('token');

        $this->postJson('/api/auth/logout', [], ['Authorization' => 'Bearer '.$token])->assertNoContent();
        $this->getJson('/api/auth/me', ['Authorization' => 'Bearer '.$token])->assertUnauthorized();
    }

    public function test_expired_temporary_password_cannot_log_in(): void
    {
        $this->makeUser([
            'username' => '1001',
            'must_change_password' => true,
            'temp_password_expires_at' => now()->subDay(),
        ]);

        $this->login('1001')->assertUnauthorized()->assertJsonPath('code', 'temp_password_expired');
    }

    public function test_change_password_rules_and_session_invalidation(): void
    {
        $this->makeUser(['username' => '1001', 'must_change_password' => true]);
        $tokenA = $this->login('1001')->json('token');
        $tokenB = $this->login('1001')->json('token');

        // Too short, and a wrong current password are both refused.
        $this->postJson('/api/auth/change-password',
            ['current_password' => 'password123', 'new_password' => 'short'],
            ['Authorization' => 'Bearer '.$tokenA])->assertUnprocessable();
        $this->postJson('/api/auth/change-password',
            ['current_password' => 'nope', 'new_password' => 'newpassword1'],
            ['Authorization' => 'Bearer '.$tokenA])->assertUnprocessable();

        $this->postJson('/api/auth/change-password',
            ['current_password' => 'password123', 'new_password' => 'newpassword1'],
            ['Authorization' => 'Bearer '.$tokenA])->assertNoContent();

        // The other session is dead; this session still works; the new
        // password logs in and must_change_password is cleared.
        $this->getJson('/api/auth/me', ['Authorization' => 'Bearer '.$tokenB])->assertUnauthorized();
        $this->getJson('/api/auth/me', ['Authorization' => 'Bearer '.$tokenA])->assertOk()
            ->assertJsonPath('must_change_password', false);
        $this->login('1001', 'newpassword1')->assertOk();
        $this->login('1001', 'password123')->assertUnauthorized();
    }

    public function test_admin_can_provision_an_account_and_gets_the_temp_password_once(): void
    {
        $token = $this->adminToken();

        $response = $this->postJson('/api/auth/accounts', [
            'username' => '2001',
            'full_name' => 'موظف جديد',
            'phone' => '0500000009',
            'role' => 'contributor',
            'capabilities' => ['manage_projects'],
            'department_id' => $this->dept->id,
            'clearance' => 'internal',
        ], ['Authorization' => 'Bearer '.$token]);

        $response->assertCreated()
            ->assertJsonStructure(['user' => ['username', 'capabilities'], 'temporary_password'])
            ->assertJsonPath('user.capabilities', ['manage_projects']);

        $tempPassword = $response->json('temporary_password');
        $this->assertNotEmpty($tempPassword);

        // The new account logs in with the one-time password and must change it.
        $this->login('2001', $tempPassword)->assertOk()->assertJsonPath('user.must_change_password', true);
        $this->assertDatabaseHas('audit_logs', ['action' => 'user.created']);

        // A later /me never returns the temporary password.
        $this->assertArrayNotHasKey('temporary_password', $this->getJson('/api/auth/me',
            ['Authorization' => 'Bearer '.$this->login('2001', $tempPassword)->json('token')])->json());
    }

    public function test_provisioning_validation_and_non_admin_forbidden(): void
    {
        $token = $this->adminToken();

        // Missing phone (required) and duplicate username are rejected.
        $this->postJson('/api/auth/accounts', [
            'username' => '2001', 'full_name' => 'x', 'role' => 'viewer',
            'department_id' => $this->dept->id, 'clearance' => 'public',
        ], ['Authorization' => 'Bearer '.$token])->assertUnprocessable();

        $this->makeUser(['username' => '2001']);
        $this->postJson('/api/auth/accounts', [
            'username' => '2001', 'full_name' => 'x', 'phone' => '0500',
            'role' => 'viewer', 'department_id' => $this->dept->id, 'clearance' => 'public',
        ], ['Authorization' => 'Bearer '.$token])->assertUnprocessable();

        // A contributor may not provision accounts.
        $viewer = $this->makeUser(['username' => '1002', 'role' => User::ROLE_CONTRIBUTOR]);
        $viewerToken = $this->login('1002')->json('token');
        $this->postJson('/api/auth/accounts', [
            'username' => '2002', 'full_name' => 'x', 'phone' => '0500',
            'role' => 'viewer', 'department_id' => $this->dept->id, 'clearance' => 'public',
        ], ['Authorization' => 'Bearer '.$viewerToken])->assertForbidden();
    }

    public function test_issue_temp_password_is_admin_only(): void
    {
        $adminToken = $this->adminToken();
        $user = $this->makeUser(['username' => '1001']);

        $response = $this->postJson("/api/auth/accounts/{$user->id}/temporary-password", [],
            ['Authorization' => 'Bearer '.$adminToken]);
        $response->assertOk()->assertJsonStructure(['temporary_password']);

        $viewerToken = $this->login('1001', $response->json('temporary_password'))->json('token');
        $this->postJson("/api/auth/accounts/{$user->id}/temporary-password", [],
            ['Authorization' => 'Bearer '.$viewerToken])->assertForbidden();
    }

    public function test_block_and_unblock_flow(): void
    {
        $adminToken = $this->adminToken();
        $user = $this->makeUser(['username' => '1001']);

        // An admin cannot block their own account.
        $admin = User::where('username', 'admin1')->first();
        $this->postJson("/api/auth/accounts/{$admin->id}/block", [],
            ['Authorization' => 'Bearer '.$adminToken])->assertUnprocessable();

        $this->postJson("/api/auth/accounts/{$user->id}/block", [],
            ['Authorization' => 'Bearer '.$adminToken])->assertOk();
        $this->assertEquals(User::STATUS_DISABLED, $user->fresh()->status);
        $this->login('1001')->assertForbidden()->assertJsonPath('code', 'account_disabled');

        $response = $this->postJson("/api/auth/accounts/{$user->id}/unblock", [],
            ['Authorization' => 'Bearer '.$adminToken]);
        $response->assertOk()->assertJsonStructure(['temporary_password']);

        $this->assertEquals(User::STATUS_ACTIVE, $user->fresh()->status);
        $this->login('1001', $response->json('temporary_password'))->assertOk();
        $this->assertDatabaseHas('audit_logs', ['action' => 'user.unblocked']);
    }

    public function test_accounts_list_is_admin_only(): void
    {
        $this->makeUser(['username' => '1001']);
        $viewerToken = $this->login('1001')->json('token');

        $this->getJson('/api/auth/accounts', ['Authorization' => 'Bearer '.$viewerToken])->assertForbidden();
        $this->getJson('/api/auth/accounts', ['Authorization' => 'Bearer '.$this->adminToken()])
            ->assertOk()->assertJsonStructure(['data']);
    }

    public function test_admin_can_list_and_revoke_user_sessions(): void
    {
        $adminToken = $this->adminToken();
        $user = $this->makeUser(['username' => '1004']);
        $token1 = $this->login('1004')->json('token');
        $token2 = $this->login('1004')->json('token');

        $sessions = $this->getJson("/api/auth/accounts/{$user->id}/sessions", [
            'Authorization' => 'Bearer '.$adminToken,
        ])->assertOk()->json('data');
        $this->assertCount(2, $sessions);

        // Revoke only the first session: token1 fails with 401, token2 still works.
        $this->deleteJson("/api/auth/accounts/{$user->id}/sessions/{$sessions[0]['id']}", [], [
            'Authorization' => 'Bearer '.$adminToken,
        ])->assertNoContent();
        $this->app['auth']->forgetGuards();

        $this->getJson('/api/auth/me', ['Authorization' => 'Bearer '.$token1])->assertUnauthorized();
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/auth/me', ['Authorization' => 'Bearer '.$token2])->assertOk();
        $this->assertDatabaseHas('audit_logs', ['action' => 'session.revoked', 'item_id' => $user->id]);

        // Revoke all remaining sessions.
        $this->deleteJson("/api/auth/accounts/{$user->id}/sessions", [], [
            'Authorization' => 'Bearer '.$adminToken,
        ])->assertOk()->assertJsonPath('revoked_count', 1);
        $this->app['auth']->forgetGuards();

        $this->getJson('/api/auth/me', ['Authorization' => 'Bearer '.$token2])->assertUnauthorized();
        $this->assertDatabaseHas('audit_logs', ['action' => 'session.revoked_all', 'item_id' => $user->id]);
    }

    public function test_admin_can_edit_user_role_and_capabilities(): void
    {
        $adminToken = $this->adminToken();
        $user = $this->makeUser(['username' => '1005', 'role' => User::ROLE_VIEWER]);
        $userToken = $this->login('1005')->json('token');

        // Viewer cannot view overview or create projects.
        $this->getJson('/api/overview', ['Authorization' => 'Bearer '.$userToken])->assertForbidden();
        $this->app['auth']->forgetGuards();

        // Admin upgrades 1005 to Knowledge Manager + manage_projects.
        $this->putJson("/api/auth/accounts/{$user->id}", [
            'role' => User::ROLE_KNOWLEDGE_MANAGER,
            'capabilities' => [User::CAPABILITY_MANAGE_PROJECTS],
        ], ['Authorization' => 'Bearer '.$adminToken])
            ->assertOk()
            ->assertJsonPath('data.role', User::ROLE_KNOWLEDGE_MANAGER)
            ->assertJsonPath('data.capabilities.0', User::CAPABILITY_MANAGE_PROJECTS);

        $this->assertDatabaseHas('audit_logs', ['action' => 'user.role_updated', 'item_id' => $user->id]);

        // With the SAME token (no new login), /auth/me & /overview reflect new role immediately.
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/auth/me', ['Authorization' => 'Bearer '.$userToken])
            ->assertOk()
            ->assertJsonPath('role', User::ROLE_KNOWLEDGE_MANAGER);
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/overview', ['Authorization' => 'Bearer '.$userToken])->assertOk();
    }
}
