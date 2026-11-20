<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Laravel\Sanctum\HasApiTokens;

/**
 * A system user.
 *
 * Identity is the USERNAME (employee number) — there is no email field
 * anywhere in this system. Exactly one base role per user; the two extra
 * capabilities (manage_projects, review_approve) live in
 * user_capabilities. Passwords are hashed with Argon2id.
 *
 * Clearance ranks (higher clears more): public 0 < internal 1 <
 * confidential 2. Access needs department membership AND clearance >=
 * the content's level — see AuthorizationService.
 */
class User extends Authenticatable
{
    use HasApiTokens, HasFactory;

    public const ROLE_ADMIN = 'system_administrator';
    public const ROLE_KNOWLEDGE_MANAGER = 'knowledge_manager';
    public const ROLE_CONTRIBUTOR = 'contributor';
    public const ROLE_VIEWER = 'viewer';

    public const ROLES = [
        self::ROLE_ADMIN,
        self::ROLE_KNOWLEDGE_MANAGER,
        self::ROLE_CONTRIBUTOR,
        self::ROLE_VIEWER,
    ];

    public const CLEARANCE_PUBLIC = 'public';
    public const CLEARANCE_INTERNAL = 'internal';
    public const CLEARANCE_CONFIDENTIAL = 'confidential';

    public const CLEARANCE_RANK = [
        self::CLEARANCE_PUBLIC => 0,
        self::CLEARANCE_INTERNAL => 1,
        self::CLEARANCE_CONFIDENTIAL => 2,
    ];

    public const CAPABILITY_MANAGE_PROJECTS = 'manage_projects';
    public const CAPABILITY_REVIEW = 'review_approve';

    public const CAPABILITIES = [
        self::CAPABILITY_MANAGE_PROJECTS,
        self::CAPABILITY_REVIEW,
    ];

    public const STATUS_PENDING = 'pending';
    public const STATUS_ACTIVE = 'active';
    public const STATUS_LOCKED = 'locked';
    public const STATUS_DISABLED = 'disabled';
    public const STATUS_ARCHIVED = 'archived';

    public const STATUSES = [
        self::STATUS_PENDING,
        self::STATUS_ACTIVE,
        self::STATUS_LOCKED,
        self::STATUS_DISABLED,
        self::STATUS_ARCHIVED,
    ];

    protected $fillable = [
        'username',
        'full_name',
        'phone',
        'password',
        'role',
        'clearance',
        'department_id',
        'last_department_id',
        'status',
        'must_change_password',
        'temp_password_expires_at',
        'failed_login_attempts',
        'locked_until',
        'reset_failed_attempts',
        'reset_blocked_until',
    ];

    protected $hidden = [
        'password',
    ];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'must_change_password' => 'boolean',
            'temp_password_expires_at' => 'datetime',
            'locked_until' => 'datetime',
            'reset_blocked_until' => 'datetime',
        ];
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    public function lastDepartment(): BelongsTo
    {
        return $this->belongsTo(Department::class, 'last_department_id');
    }

    public function capabilities(): HasMany
    {
        return $this->hasMany(UserCapability::class);
    }

    /** Display preferences (Module 12); may be absent → defaults apply. */
    public function preferences(): HasOne
    {
        return $this->hasOne(UserPreference::class);
    }

    /** Notification mute flags (Module 9). */
    public function notificationPreferences(): HasMany
    {
        return $this->hasMany(UserNotificationPreference::class);
    }

    /** Capability names granted to this user, e.g. ['manage_projects']. */
    public function capabilityNames(): array
    {
        return $this->capabilities()->pluck('capability')->all();
    }

    public function hasCapability(string $capability): bool
    {
        if ($this->relationLoaded('capabilities')) {
            return $this->capabilities->contains('capability', $capability);
        }

        return $this->capabilities()->where('capability', $capability)->exists();
    }

    public function isAdmin(): bool
    {
        return $this->role === self::ROLE_ADMIN;
    }

    public function clearanceRank(): int
    {
        return self::CLEARANCE_RANK[$this->clearance] ?? 0;
    }

    /**
     * Departments this user may work in: their own department plus its
     * ACTIVE sub-departments (membership includes active sub-departments
     * automatically). Archived sub-departments are NOT included — they
     * are read-only history, handled separately in AuthorizationService.
     */
    public function accessibleDepartmentIds(): array
    {
        if (! $this->department_id) {
            return [];
        }

        $ids = [$this->department_id];
        $department = $this->department()->first();

        if ($department) {
            $ids = array_merge($ids, $department->activeDescendantIds());
        }

        return array_values(array_unique($ids));
    }
}
