<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Authentication Defaults
    |--------------------------------------------------------------------------
    | The API is stateless and uses Sanctum personal-access tokens.
    | Login is by username (employee number) + password only.
    | There is no email in this system: no email field, no activation
    | or password reset by email, no SMTP.
    */
    'defaults' => [
        'guard' => 'api',
        'passwords' => 'users',
    ],

    'guards' => [
        // Session guard — exists only so Sanctum can check it first
        // (see config/sanctum.php). The API never uses sessions.
        'web' => [
            'driver' => 'session',
            'provider' => 'users',
        ],
        'api' => [
            'driver' => 'sanctum',
            'provider' => 'users',
        ],
    ],

    'providers' => [
        'users' => [
            'driver' => 'eloquent',
            'model' => App\Models\User::class,
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Password Reset Settings
    |--------------------------------------------------------------------------
    | Reset is NOT the Laravel email flow. A user submits username +
    | full name + phone to a requests list; an admin issues a one-time
    | temporary password in person or to the registered phone only.
    | These settings exist only so the framework does not break if a
    | password broker is referenced; the real flow is in Phase 1.
    | Temporary passwords are valid 7 days (see AuthService, Phase 1).
    */
    'passwords' => [
        'users' => [
            'provider' => 'users',
            'table' => 'password_reset_tokens',
            'expire' => 60 * 24 * 7, // 7 days, matching the temp-password rule
            'throttle' => 60,
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Password Confirmation Timeout
    |--------------------------------------------------------------------------
    */
    'password_timeout' => 10800,

];
