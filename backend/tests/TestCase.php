<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /**
     * The application instance persists across HTTP calls within one
     * test, and the auth guard caches the first user it resolves — so a
     * later request with a different (or revoked) token would still see
     * the first user. Production boots a fresh app per request, so each
     * request must re-authenticate from its own token here too.
     */
    public function call($method, $uri, $parameters = [], $cookies = [], $files = [], $server = [], $content = null)
    {
        if (isset($this->app)) {
            $this->app->make('auth')->forgetGuards();
        }

        return parent::call($method, $uri, $parameters, $cookies, $files, $server, $content);
    }
}
