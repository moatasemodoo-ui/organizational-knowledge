<?php

namespace Tests\Feature;

use Tests\TestCase;

/**
 * Phase 0 smoke test: the API boots and the health endpoint answers.
 * Run with:  php artisan test   (or:  vendor/bin/phpunit)
 */
class HealthTest extends TestCase
{
    public function test_health_endpoint_returns_ok(): void
    {
        $response = $this->getJson('/api/health');

        $response->assertOk();
        $response->assertExactJson(['status' => 'ok']);
    }
}
