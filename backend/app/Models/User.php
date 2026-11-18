<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Laravel\Sanctum\HasApiTokens;

/**
 * A system user.
 *
 * Identity is the USERNAME (employee number) — there is no email field
 * anywhere in this system. Phase 1 adds the real columns: full_name,
 * phone (required), base role, granted capabilities, department,
 * clearance, account status, and the temporary-password fields.
 * Passwords are hashed with Argon2 (Laravel's default hasher).
 */
class User extends Authenticatable
{
    use HasApiTokens, HasFactory;

    /**
     * Attributes that may be mass-assigned.
     */
    protected $fillable = [
        'username',
        'full_name',
        'phone',
        'password',
    ];

    /**
     * Attributes hidden from JSON responses (never leak hashes or tokens).
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * Attribute casts.
     */
    protected function casts(): array
    {
        return [
            'password' => 'hashed',
        ];
    }
}
