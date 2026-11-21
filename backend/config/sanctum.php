<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Stateful Domains
    |--------------------------------------------------------------------------
    | Sanctum tokens are used for the API; no cookie-based SPA session.
    | These domains exist only for the local development setup.
    */
    'stateful' => explode(',', env('SANCTUM_STATEFUL_DOMAINS', sprintf(
        '%s%s',
        'localhost,localhost:3000,127.0.0.1,127.0.0.1:8000,::1',
        env('APP_URL') ? ','.parse_url(env('APP_URL'), PHP_URL_HOST) : ''
    ))),

    /*
    |--------------------------------------------------------------------------
    | Sanctum Guards
    |--------------------------------------------------------------------------
    */
    /*
    | Sanctum first checks these session guards, then falls back to the
    | bearer token. This MUST NOT list the `api` guard: `api` itself uses
    | the Sanctum driver, so listing it here recurses forever
    | (Sanctum Guard -> api guard -> Sanctum Guard ...). The API is
    | stateless and token-only; `web` exists only as the session guard
    | Sanctum checks first (it never authenticates API requests).
    */
    'guard' => ['web'],

    /*
    |--------------------------------------------------------------------------
    | Expiration Minutes
    |--------------------------------------------------------------------------
    | Tokens expire 7 days after issue (audit 2026-11-21): a stolen
    | token must not work forever. The system still revokes tokens on
    | password change, block, and logout, and sessions are capped at
    | 5 per user (see the security rules in docs/06-*).
    */
    'expiration' => env('SANCTUM_EXPIRATION', 10080),

    /*
    |--------------------------------------------------------------------------
    | Token Prefix
    |--------------------------------------------------------------------------
    */
    'token_prefix' => env('SANCTUM_TOKEN_PREFIX', ''),

    /*
    |--------------------------------------------------------------------------
    | Sanctum Middleware
    |--------------------------------------------------------------------------
    */
    'middleware' => [
        'authenticate_session' => Laravel\Sanctum\Http\Middleware\AuthenticateSession::class,
        'encrypt_cookies' => Illuminate\Cookie\Middleware\EncryptCookies::class,
        'validate_csrf_token' => Illuminate\Foundation\Http\Middleware\ValidateCsrfToken::class,
    ],

];
