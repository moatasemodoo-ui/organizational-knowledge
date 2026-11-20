<?php

namespace App\Services;

use App\Models\Setting;
use App\Models\User;

/**
 * Admin-managed system settings (Module 11, SC-01..SC-05).
 *
 * One settings page, 5 sections: Organization, Departments, Content,
 * Security, Backup. Departments are managed on their own page and
 * backups through BackupService — this service owns the scalar values
 * of the other three sections.
 *
 * DEFAULTS = the behaviour the system shipped with in Phases 1–4, so a
 * fresh install (no settings rows) behaves exactly as before. The
 * numbers are WIRED, not decorative: AuthService reads the security
 * numbers from here, UploadFileRequest reads files_max_mb, and the
 * trash purge reads trash_days.
 */
class SettingsService
{
    public const SECTION_ORGANIZATION = 'organization';
    public const SECTION_CONTENT = 'content';
    public const SECTION_SECURITY = 'security';

    /** Sections PUT /settings accepts. */
    public const EDITABLE_SECTIONS = [
        self::SECTION_ORGANIZATION,
        self::SECTION_CONTENT,
        self::SECTION_SECURITY,
    ];

    /** @var array<string, string|null>|null Per-request cache of stored rows. */
    private ?array $stored = null;

    /**
     * Every known key with its default. Defaults for files_max_mb /
     * trash_days come from config/files.php so the FILES_MAX_MB env and
     * the old config behaviour keep working until an admin saves a row.
     *
     * @return array<string, mixed>
     */
    public function defaults(): array
    {
        return [
            // Organization.
            'org_name' => (string) config('app.name', 'Organizational Knowledge Platform'),
            'org_logo_path' => null,
            'default_language' => 'ar',
            // Content.
            'files_max_mb' => (int) config('files.max_mb', 100),
            'trash_days' => (int) config('files.trash_days', 30),
            // Security (Phase 1 numbers — AuthService constants mirror these).
            'password_min_length' => AuthService::MIN_PASSWORD_LENGTH,
            'login_max_attempts' => AuthService::MAX_FAILED_LOGINS,
            'login_lock_minutes' => AuthService::LOGIN_LOCK_MINUTES,
            'reset_temp_block_attempts' => AuthService::RESET_TEMP_BLOCK_AFTER,
            'reset_permanent_block_attempts' => AuthService::RESET_PERMANENT_BLOCK_AFTER,
            'max_sessions' => AuthService::MAX_SESSIONS,
        ];
    }

    /** Keys grouped by editable section (departments/backup are not scalar). */
    public function sectionKeys(): array
    {
        return [
            self::SECTION_ORGANIZATION => ['org_name', 'org_logo_path', 'default_language'],
            self::SECTION_CONTENT => ['files_max_mb', 'trash_days'],
            self::SECTION_SECURITY => [
                'password_min_length', 'login_max_attempts', 'login_lock_minutes',
                'reset_temp_block_attempts', 'reset_permanent_block_attempts', 'max_sessions',
            ],
        ];
    }

    public function get(string $key): mixed
    {
        $stored = $this->stored();
        if (array_key_exists($key, $stored) && $stored[$key] !== null) {
            return $this->cast($key, $stored[$key]);
        }

        return $this->defaults()[$key] ?? null;
    }

    public function getInt(string $key): int
    {
        return (int) $this->get($key);
    }

    public function set(string $key, mixed $value, ?User $actor = null): void
    {
        Setting::updateOrCreate(
            ['key' => $key],
            ['value' => $value === null ? null : (string) $value, 'updated_by' => $actor?->id],
        );
        $this->stored = null;
    }

    /**
     * The full settings document for GET /settings: the three scalar
     * sections (values + defaults applied), ready for the admin page.
     */
    public function sections(): array
    {
        $out = [];
        foreach ($this->sectionKeys() as $section => $keys) {
            $out[$section] = [];
            foreach ($keys as $key) {
                $out[$section][$key] = $this->get($key);
            }
        }

        return $out;
    }

    /** @return array<string, string|null> */
    private function stored(): array
    {
        if ($this->stored === null) {
            $this->stored = Setting::query()->pluck('value', 'key')->all();
        }

        return $this->stored;
    }

    private function cast(string $key, string $value): mixed
    {
        $default = $this->defaults()[$key] ?? null;

        return is_int($default) ? (int) $value : $value;
    }
}
