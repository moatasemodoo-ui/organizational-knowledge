<?php

namespace App\Services;

use App\Models\Notification;
use App\Models\PasswordResetRequest;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * All Module 1 account rules live here — controllers stay thin.
 *
 * Username-only auth, NO email anywhere. Rules (Simplified Requirements):
 * - Password minimum 8 characters for everyone, Argon2id hashing.
 * - Admin-issued one-time temporary password, valid 7 days, forced change
 *   on first login. The plain temporary password is returned ONLY to the
 *   admin at issue time, once — the API never stores or returns it again.
 * - 5 failed logins -> 15-minute lock.
 * - Maximum 5 sessions (Sanctum tokens); a 6th login revokes the oldest.
 * - Password change invalidates the user's other sessions.
 * - Offline reset: username + full name + phone must ALL match. A
 *   mismatch is rejected with a generic message (never which field).
 *   3 failed reset attempts -> 30-minute block; 6 failed attempts ->
 *   permanent block (status Disabled), unlockable only by an admin
 *   in person, who then issues a new temporary password.
 *
 * Phase 5: the security numbers (attempts, lock minutes, sessions,
 * password minimum, reset thresholds) are read from SettingsService —
 * the constants below are only the factory defaults a fresh install
 * starts from. The 30-minute reset block length itself stays fixed
 * product behaviour, as approved.
 */
class AuthService
{
    public const TEMP_PASSWORD_DAYS = 7;
    public const MAX_FAILED_LOGINS = 5;
    public const LOGIN_LOCK_MINUTES = 15;
    public const MAX_SESSIONS = 5;
    public const MIN_PASSWORD_LENGTH = 8;
    public const RESET_TEMP_BLOCK_AFTER = 3;
    public const RESET_TEMP_BLOCK_MINUTES = 30;
    public const RESET_PERMANENT_BLOCK_AFTER = 6;

    public function __construct(
        private AuditService $audit,
        private SettingsService $settings,
        private NotificationService $notifications,
    ) {
    }

    /**
     * @return array{user: User, token: string}|array{error: string, code: string, status: int, locked_until?: string}
     */
    public function login(string $username, string $password, ?Request $request = null): array
    {
        $user = User::where('username', $username)->first();

        // Unknown username: same generic answer as a wrong password, so
        // the response never reveals whether the username exists.
        if ($user === null || ! Hash::check($password, $user->password)) {
            if ($user !== null) {
                $this->registerFailedLogin($user, $request);
            }

            return ['error' => 'invalid_credentials', 'code' => 'invalid_credentials', 'status' => 401];
        }

        if ($user->status === User::STATUS_DISABLED) {
            return ['error' => 'account_disabled', 'code' => 'account_disabled', 'status' => 403];
        }

        if ($user->status === User::STATUS_ARCHIVED) {
            return ['error' => 'account_archived', 'code' => 'account_archived', 'status' => 403];
        }

        // A lock expires on its own: the account reactivates automatically.
        if ($user->locked_until !== null && $user->locked_until->isFuture()) {
            return [
                'error' => 'account_locked',
                'code' => 'account_locked',
                'status' => 423,
                'locked_until' => $user->locked_until->toISOString(),
            ];
        }

        if ($user->status === User::STATUS_LOCKED) {
            $user->update([
                'status' => User::STATUS_ACTIVE,
                'failed_login_attempts' => 0,
                'locked_until' => null,
            ]);
        }

        // A temporary password that expired is useless — only an admin
        // can issue a new one (in person / to the registered phone).
        if ($user->must_change_password
            && $user->temp_password_expires_at !== null
            && $user->temp_password_expires_at->isPast()
        ) {
            return ['error' => 'temp_password_expired', 'code' => 'temp_password_expired', 'status' => 401];
        }

        $user->update([
            'failed_login_attempts' => 0,
            'locked_until' => null,
            'status' => User::STATUS_ACTIVE,
            // Last-used department is remembered automatically (no admin
            // setting): first login adopts the user's home department.
            'last_department_id' => $user->last_department_id ?? $user->department_id,
        ]);

        $tokenResult = $user->createToken('api-token');
        $device = $request?->userAgent() ? Str::limit($request->userAgent(), 500, '') : 'unavailable';
        $ipAddress = $request?->ip() ?: 'unavailable';
        $tokenResult->accessToken->forceFill([
            'ip_address' => $ipAddress,
            'user_agent' => $device,
        ])->save();
        $token = $tokenResult->plainTextToken;
        $this->enforceMaxSessions($user);

        $this->audit->record($user, 'login.success', 'user', $user->id, [
            'device' => $device,
            'ip_address' => $ipAddress,
        ], $request);

        return ['user' => $user->fresh(), 'token' => $token];
    }

    private function registerFailedLogin(User $user, ?Request $request): void
    {
        $user->increment('failed_login_attempts');
        $user->refresh();

        if ($user->failed_login_attempts >= $this->settings->getInt('login_max_attempts')) {
            $user->update([
                'status' => User::STATUS_LOCKED,
                'locked_until' => now()->addMinutes($this->settings->getInt('login_lock_minutes')),
            ]);

            $this->audit->record($user, 'login.locked', 'user', $user->id, [
                'failed_attempts' => $user->failed_login_attempts,
                'locked_until' => $user->locked_until->toISOString(),
            ], $request);
        }
    }

    /** Maximum sessions (setting, default 5): one more login revokes the oldest token. */
    private function enforceMaxSessions(User $user): void
    {
        $maxSessions = $this->settings->getInt('max_sessions');
        $tokens = $user->tokens()->orderBy('created_at')->orderBy('id')->get();

        if ($tokens->count() > $maxSessions) {
            $tokens->slice(0, $tokens->count() - $maxSessions)
                ->each(fn ($token) => $token->delete());
        }
    }

    /**
     * Change password. Minimum 8 characters. Other sessions are
     * invalidated; the current token stays valid so the user is not
     * thrown out mid-request.
     */
    public function changePassword(User $user, string $currentPassword, string $newPassword, ?Request $request = null): bool
    {
        if (! Hash::check($currentPassword, $user->password)) {
            return false;
        }

        $user->update([
            'password' => $newPassword, // 'hashed' cast hashes with Argon2id
            'must_change_password' => false,
            'temp_password_expires_at' => null,
        ]);

        // Invalidate every other session (the current token is kept).
        $currentTokenId = $request?->user()?->currentAccessToken()?->id;
        $user->tokens()->when($currentTokenId, fn ($q) => $q->where('id', '!=', $currentTokenId))->delete();

        $this->audit->record($user, 'user.password_changed', 'user', $user->id, [], $request);

        return true;
    }

    /** A temporary password the user can type: 10 letters/digits. */
    public static function generateTempPassword(): string
    {
        do {
            $password = Str::random(10);
        } while (! preg_match('/[A-Z]/', $password) || ! preg_match('/[0-9]/', $password));

        return $password;
    }

    /**
     * Issue a new one-time temporary password (admin only, called from
     * the controller after the authorization check). Returns the plain
     * password ONCE — the caller must show it to the admin only.
     */
    public function issueTempPassword(User $admin, User $user, ?Request $request = null): string
    {
        $tempPassword = self::generateTempPassword();

        $user->update([
            'password' => $tempPassword,
            'must_change_password' => true,
            'temp_password_expires_at' => now()->addDays(self::TEMP_PASSWORD_DAYS),
        ]);

        $this->audit->record($admin, 'user.temp_password_issued', 'user', $user->id, [
            'expires_at' => $user->temp_password_expires_at->toISOString(),
        ], $request);

        return $tempPassword;
    }

    /**
     * Provision a new account (admin only). Returns the user plus the
     * one-time temporary password, shown once.
     *
     * @return array{user: User, temporary_password: string}
     */
    public function createAccount(User $admin, array $data, ?Request $request = null): array
    {
        $tempPassword = self::generateTempPassword();

        $user = User::create([
            'username' => $data['username'],
            'full_name' => $data['full_name'],
            'phone' => $data['phone'],
            'password' => $tempPassword,
            'role' => $data['role'],
            'clearance' => $data['clearance'],
            'department_id' => $data['department_id'],
            'status' => User::STATUS_ACTIVE,
            'must_change_password' => true,
            'temp_password_expires_at' => now()->addDays(self::TEMP_PASSWORD_DAYS),
        ]);

        foreach ($data['capabilities'] ?? [] as $capability) {
            $user->capabilities()->create(['capability' => $capability]);
        }

        $this->audit->record($admin, 'user.created', 'user', $user->id, [
            'username' => $user->username,
            'role' => $user->role,
            'department_id' => $user->department_id,
            'clearance' => $user->clearance,
        ], $request);

        return ['user' => $user->fresh(), 'temporary_password' => $tempPassword];
    }

    /**
     * Submit an offline password-reset request. ALWAYS returns the same
     * generic outcome to the caller — the response never reveals whether
     * the username exists or whether the data matched. Only a matching
     * request creates a pending row for the admin; mismatches only move
     * the user's failure counter (3 = 30-minute block, 6 = permanent).
     *
     * @return array{status: int} Always HTTP 202.
     */
    public function submitResetRequest(array $data, ?Request $request = null): array
    {
        $user = User::where('username', $data['username'])->first();

        if ($user === null || $user->status === User::STATUS_DISABLED) {
            return ['status' => 202];
        }

        // While temporarily blocked, requests are silently ignored.
        if ($user->reset_blocked_until !== null && $user->reset_blocked_until->isFuture()) {
            return ['status' => 202];
        }

        $matches = $this->sameText($user->full_name, $data['full_name'])
            && $this->sameText($user->phone, $data['phone']);

        if (! $matches) {
            $user->increment('reset_failed_attempts');
            $user->refresh();

            if ($user->reset_failed_attempts >= $this->settings->getInt('reset_permanent_block_attempts')) {
                $user->update(['status' => User::STATUS_DISABLED]);
                $this->audit->record($user, 'user.blocked', 'user', $user->id, [
                    'reason' => 'reset_failed_attempts',
                    'attempts' => $user->reset_failed_attempts,
                ], $request);
            } elseif ($user->reset_failed_attempts >= $this->settings->getInt('reset_temp_block_attempts')) {
                $user->update(['reset_blocked_until' => now()->addMinutes(self::RESET_TEMP_BLOCK_MINUTES)]);
                $this->audit->record($user, 'password_reset.blocked', 'user', $user->id, [
                    'attempts' => $user->reset_failed_attempts,
                    'blocked_until' => $user->reset_blocked_until->toISOString(),
                ], $request);
            }

            return ['status' => 202];
        }

        // Match: a correct request clears the failure counter, and one
        // pending request per user is enough — duplicates are ignored.
        $user->update(['reset_failed_attempts' => 0, 'reset_blocked_until' => null]);

        $existing = PasswordResetRequest::where('user_id', $user->id)
            ->where('status', PasswordResetRequest::STATUS_PENDING)
            ->first();

        $created = null;
        if ($existing === null) {
            $created = PasswordResetRequest::create([
                'username' => $data['username'],
                'full_name' => $data['full_name'],
                'phone' => $data['phone'],
                'status' => PasswordResetRequest::STATUS_PENDING,
                'attempts' => 0,
                'user_id' => $user->id,
            ]);
        }

        $this->audit->record($user, 'password_reset.requested', 'password_reset_request', $created?->id ?? $existing?->id, [
            'username' => $data['username'],
        ], $request);

        // Module 9: a NEW pending request notifies every System
        // Administrator (mutable type — an admin may mute it).
        if ($created !== null) {
            $admins = User::where('role', User::ROLE_ADMIN)
                ->where('status', User::STATUS_ACTIVE)
                ->get();
            $this->notifications->notifyMany(
                $admins,
                Notification::TYPE_PASSWORD_RESET_REQUESTED,
                'طلب إعادة تعيين كلمة مرور بانتظار المراجعة',
                'وصل طلب إعادة تعيين كلمة مرور جديد ويحتاج إلى مراجعة المسؤول.',
                ['reset_request_id' => $created->id, 'username' => $data['username']],
            );
        }

        return ['status' => 202];
    }

    /** Approve a pending request: issues a temp password for that user. */
    public function approveResetRequest(User $admin, PasswordResetRequest $resetRequest, ?Request $request = null): string
    {
        $user = $resetRequest->user;

        $resetRequest->update([
            'status' => PasswordResetRequest::STATUS_APPROVED,
            'resolved_by' => $admin->id,
            'resolved_at' => now(),
        ]);

        $user->update(['reset_failed_attempts' => 0, 'reset_blocked_until' => null]);

        return $this->issueTempPassword($admin, $user, $request);
    }

    public function rejectResetRequest(User $admin, PasswordResetRequest $resetRequest, ?Request $request = null): void
    {
        $resetRequest->update([
            'status' => PasswordResetRequest::STATUS_REJECTED,
            'resolved_by' => $admin->id,
            'resolved_at' => now(),
        ]);

        $this->audit->record($admin, 'password_reset.rejected', 'password_reset_request', $resetRequest->id, [
            'username' => $resetRequest->username,
        ], $request);
    }

    /**
     * Unblock a permanently-blocked user (admin only, in person):
     * account back to Active, counters reset, and a new temporary
     * password issued. Returns the plain password ONCE.
     */
    public function unblockUser(User $admin, User $user, ?Request $request = null): string
    {
        $user->update([
            'status' => User::STATUS_ACTIVE,
            'failed_login_attempts' => 0,
            'locked_until' => null,
            'reset_failed_attempts' => 0,
            'reset_blocked_until' => null,
        ]);

        $this->audit->record($admin, 'user.unblocked', 'user', $user->id, [], $request);

        return $this->issueTempPassword($admin, $user, $request);
    }

    public function blockUser(User $admin, User $user, ?Request $request = null): void
    {
        $user->update(['status' => User::STATUS_DISABLED]);
        $user->tokens()->delete();

        $this->audit->record($admin, 'user.blocked', 'user', $user->id, [
            'reason' => 'admin_block',
        ], $request);
    }

    /** Update an existing account's base role, additive capabilities, and optional clearance (UA-04). */
    public function updateAccountAccess(User $admin, User $user, array $data, ?Request $request = null): User
    {
        $before = [
            'role' => $user->role,
            'capabilities' => $user->capabilityNames(),
            'clearance' => $user->clearance,
        ];

        $newRole = $data['role'] ?? $user->role;
        $newClearance = $data['clearance'] ?? $user->clearance;

        $user->update([
            'role' => $newRole,
            'clearance' => $newClearance,
        ]);

        if (array_key_exists('capabilities', $data)) {
            $caps = $newRole === User::ROLE_VIEWER ? [] : array_values(array_unique($data['capabilities']));
            $user->capabilities()->delete();
            foreach ($caps as $cap) {
                $user->capabilities()->create(['capability' => $cap]);
            }
        } elseif ($newRole === User::ROLE_VIEWER) {
            $user->capabilities()->delete();
        }

        $fresh = $user->fresh(['capabilities', 'department']);
        $this->audit->record($admin, 'user.role_updated', 'user', $user->id, [
            'before' => $before,
            'after' => [
                'role' => $fresh->role,
                'capabilities' => $fresh->capabilityNames(),
                'clearance' => $fresh->clearance,
            ],
        ], $request);

        return $fresh;
    }

    /** List active tokens (sessions) for a user account (UA-03.9). */
    public function listSessions(User $account, ?int $currentTokenId = null): array
    {
        return $account->tokens()
            ->orderByDesc('last_used_at')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn ($token) => [
                'id' => $token->id,
                'name' => $token->name,
                'device' => $token->user_agent ?: 'unavailable',
                'ip_address' => $token->ip_address ?: 'unavailable',
                'last_used_at' => $token->last_used_at?->toISOString(),
                'created_at' => $token->created_at?->toISOString(),
                'is_current' => $currentTokenId !== null && (int) $token->id === (int) $currentTokenId,
            ])
            ->values()
            ->all();
    }

    /** Revoke one specific session token for a user account (UA-03.9–11). */
    public function revokeSession(User $admin, User $account, int $tokenId, ?Request $request = null): bool
    {
        $token = $account->tokens()->whereKey($tokenId)->first();
        if ($token === null) {
            return false;
        }

        $device = $token->user_agent ?: 'unavailable';
        $ipAddress = $token->ip_address ?: 'unavailable';
        $token->delete();

        $this->audit->record($admin, 'session.revoked', 'user', $account->id, [
            'token_id' => $tokenId,
            'device' => $device,
            'ip_address' => $ipAddress,
        ], $request);

        return true;
    }

    /** Revoke all active sessions for a user account (UA-03.9–11). */
    public function revokeAllSessions(User $admin, User $account, ?Request $request = null): int
    {
        $tokens = $account->tokens()->get();
        $count = $tokens->count();
        if ($count === 0) {
            return 0;
        }

        $account->tokens()->delete();

        $this->audit->record($admin, 'session.revoked_all', 'user', $account->id, [
            'revoked_count' => $count,
            'device' => $request?->userAgent() ? Str::limit($request->userAgent(), 500, '') : 'unavailable',
            'ip_address' => $request?->ip() ?: 'unavailable',
        ], $request);

        return $count;
    }

    /** Names/phones match after trimming; case-insensitive (Arabic names). */
    private function sameText(string $stored, string $given): bool
    {
        return mb_strtolower(trim($stored)) === mb_strtolower(trim($given));
    }
}
