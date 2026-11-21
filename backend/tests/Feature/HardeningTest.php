<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;

/**
 * Security hardening (audit 2026-11-21): response headers, rate limits
 * on the public endpoints, Sanctum token expiration, and the generic
 * API 404 that must not leak internal model class names.
 */
class HardeningTest extends TestCase
{
    use ActsAsUsers, RefreshDatabase;

    private function makeUser(array $overrides = []): User
    {
        return User::factory()->create(array_merge([
            'department_id' => Department::factory()->create()->id,
            'password' => 'password123',
        ], $overrides));
    }

    public function test_health_response_carries_security_headers(): void
    {
        $response = $this->getJson('/api/health');

        $response->assertOk();
        $response->assertHeader('X-Content-Type-Options', 'nosniff');
        $response->assertHeader('X-Frame-Options', 'DENY');
        $response->assertHeader('Referrer-Policy', 'no-referrer');
        $response->assertHeader('Content-Security-Policy', "default-src 'none'");
        $response->assertHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    public function test_login_is_rate_limited_after_30_attempts_per_minute(): void
    {
        // A unique nonexistent username: the limiter key (username + IP)
        // cannot collide with the real logins of any other test.
        for ($i = 0; $i < 30; $i++) {
            $this->postJson('/api/auth/login', [
                'username' => 'throttle-probe',
                'password' => 'wrong-password',
            ])->assertUnauthorized();
        }

        $this->postJson('/api/auth/login', [
            'username' => 'throttle-probe',
            'password' => 'wrong-password',
        ])->assertTooManyRequests();
    }

    public function test_sanctum_token_older_than_seven_days_is_rejected(): void
    {
        $user = $this->makeUser();
        $token = $user->createToken('test')->plainTextToken;

        // A fresh token works.
        $this->getJson('/api/auth/me', ['Authorization' => 'Bearer '.$token])->assertOk();

        // The same token, issued 8 days ago, is past the 7-day expiry.
        DB::table('personal_access_tokens')
            ->where('tokenable_id', $user->id)
            ->update(['created_at' => now()->subDays(8)]);

        $this->getJson('/api/auth/me', ['Authorization' => 'Bearer '.$token])->assertUnauthorized();
    }

    public function test_missing_model_returns_generic_404_without_leaking_the_class_name(): void
    {
        $response = $this->asUser($this->makeUser())->getJson('/api/notes/999999');

        $response->assertNotFound();
        $response->assertExactJson(['code' => 'not_found', 'message' => 'Not available.']);
        $this->assertStringNotContainsString('App\\Models', $response->getContent());
        $this->assertStringNotContainsString('No query results', $response->getContent());
    }
}
