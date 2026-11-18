<?php

namespace Tests\Unit;

use App\Services\AuthorizationService;
use PHPUnit\Framework\TestCase;

/**
 * Phase 0: the authorization stub denies everything by default.
 * Phase 1 replaces these tests with the real rule (role + capability +
 * department + clearance + state).
 */
class AuthorizationServiceTest extends TestCase
{
    public function test_deny_by_default_for_guest(): void
    {
        $service = new AuthorizationService();

        $this->assertFalse($service->can(null, 'notes.create'));
    }

    public function test_deny_by_default_for_any_action(): void
    {
        $service = new AuthorizationService();

        $this->assertFalse($service->can(null, 'documents.review'));
    }
}
