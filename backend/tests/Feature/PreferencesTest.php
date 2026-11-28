<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\ActsAsUsers;
use Tests\TestCase;

/**
 * Module 12 — per-user display preferences: Gregorian/Western by
 * default, Hijri + Eastern Arabic numerals as saved choices. They ride
 * along on GET /auth/me so the client can seed its preferences store.
 */
class PreferencesTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = User::factory()->create(['password' => 'password123']);
    }

    public function test_defaults_are_gregorian_and_western(): void
    {
        $this->asUser($this->user);
        $this->getJson('/api/me/preferences')->assertOk()
            ->assertJsonPath('data.date_calendar', 'gregorian')
            ->assertJsonPath('data.numerals', 'western')
            ->assertJsonPath('data.locale', 'ar');

        // …and /auth/me carries the same defaults.
        $this->getJson('/api/auth/me')->assertOk()
            ->assertJsonPath('preferences.date_calendar', 'gregorian')
            ->assertJsonPath('preferences.numerals', 'western')
            ->assertJsonPath('preferences.locale', 'ar');
    }

    public function test_put_round_trip(): void
    {
        $this->asUser($this->user);
        $this->putJson('/api/me/preferences', [
            'date_calendar' => 'hijri', 'numerals' => 'eastern', 'locale' => 'en',
        ])->assertOk()
            ->assertJsonPath('data.date_calendar', 'hijri')
            ->assertJsonPath('data.numerals', 'eastern')
            ->assertJsonPath('data.locale', 'en');

        $this->getJson('/api/me/preferences')
            ->assertJsonPath('data.date_calendar', 'hijri')
            ->assertJsonPath('data.numerals', 'eastern')
            ->assertJsonPath('data.locale', 'en');
        $this->getJson('/api/auth/me')
            ->assertJsonPath('preferences.date_calendar', 'hijri')
            ->assertJsonPath('preferences.locale', 'en');

        // Partial update keeps the other value.
        $this->putJson('/api/me/preferences', ['numerals' => 'western'])->assertOk();
        $this->getJson('/api/me/preferences')
            ->assertJsonPath('data.date_calendar', 'hijri')
            ->assertJsonPath('data.numerals', 'western')
            ->assertJsonPath('data.locale', 'en');
    }

    public function test_invalid_values_are_rejected(): void
    {
        $this->asUser($this->user);
        $this->putJson('/api/me/preferences', ['date_calendar' => 'lunar'])->assertStatus(422);
        $this->putJson('/api/me/preferences', ['numerals' => 'roman'])->assertStatus(422);
        $this->putJson('/api/me/preferences', ['locale' => 'fr'])->assertStatus(422);
        $this->putJson('/api/me/preferences', ['home_tour_completed' => 'maybe'])->assertStatus(422);
    }

    public function test_home_tour_completed_persists_per_user(): void
    {
        $this->asUser($this->user);
        $this->getJson('/api/me/preferences')
            ->assertOk()
            ->assertJsonPath('data.home_tour_completed', false);

        $this->putJson('/api/me/preferences', ['home_tour_completed' => true])
            ->assertOk()
            ->assertJsonPath('data.home_tour_completed', true);

        $this->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('preferences.home_tour_completed', true);
    }
}
