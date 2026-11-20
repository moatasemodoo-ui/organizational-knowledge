<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Default Hash Driver
    |--------------------------------------------------------------------------
    | Passwords are hashed with Argon2id (Simplified Requirements, Module 1:
    minimum 8 characters for everyone, Argon2 storage). Argon2id is the
    memory-hard winner of the Password Hashing Competition and Laravel's
    recommended hasher for new applications.
    */
    'driver' => env('HASH_DRIVER', 'argon2id'),

    /*
    |--------------------------------------------------------------------------
    | Bcrypt Options
    |--------------------------------------------------------------------------
    | Kept only as a fallback: the driver above is Argon2id, so these
    | options are not used unless HASH_DRIVER is changed to bcrypt.
    */
    'bcrypt' => [
        'rounds' => env('BCRYPT_ROUNDS', 12),
        'verify' => true,
    ],

    /*
    |--------------------------------------------------------------------------
    | Argon Options
    |--------------------------------------------------------------------------
    */
    'argon' => [
        'memory' => 65536,
        'threads' => 1,
        'time' => 4,
        'verify' => true,
    ],

];
