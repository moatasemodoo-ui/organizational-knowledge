<?php

namespace App\Services;

use App\Models\Department;
use App\Models\User;

/**
 * Central authorization check for the whole system.
 *
 * THE GOLDEN RULE (Simplified Requirements, Module 1): every module must
 * call this ONE function — never re-implement the check, never trust the
 * frontend, never check only the role.
 *
 * A user may act on an item only when ALL of these hold:
 *   1. their base role or a granted capability allows the action, AND
 *   2. they belong to the item's department (or an active sub-department
 *      of it), AND
 *   3. their clearance is >= the item's confidentiality level, AND
 *   4. the item's current state allows the action (e.g. only an
 *      In-Review document can be reviewed; an Archived item is read-only).
 *
 * Deny by default: an unknown action, a missing department, a missing
 * clearance, or a non-active account is always denied.
 *
 * The $item may be an Eloquent model or an array with the keys
 * department_id, confidentiality_level (or level), and status (or state).
 * Actions without an item (e.g. users.manage) check role/capability only.
 */
class AuthorizationService
{
    /** Actions only the System Administrator may do. */
    private const ADMIN_ONLY = [
        'users.manage',
        'users.create',
        'users.issue_temp_password',
        'users.block',
        'users.unblock',
        'reset_requests.manage',
        'departments.create',
        'departments.rename',
        'departments.move',
        'departments.archive',
        // Phase 5: the settings page and backups are the admin's alone.
        'settings.manage',
    ];

    /** Actions the System Administrator or Knowledge Manager may do. */
    private const ADMIN_OR_KM = [
        'handover.manage',
        // Phase 5: managers may read the audit log and the Overview.
        'audit.view',
        'overview.view',
        // Phase 2: template definitions and whole-folder archive are
        // managed by Admin / Knowledge Manager.
        'templates.manage',
        'files.archive_folder',
        // Phase 3: returning a stale claim to the queue and manually
        // archiving an approved document are manager actions.
        'documents.return_to_queue',
        'documents.archive',
    ];

    /** Actions any active account may do (content checks still apply). */
    private const ANY_ACTIVE = [
        'departments.view',
        'notes.read',
        'files.read',
        'documents.read',
        'search.use',
        // Phase 2: everyone picks from active templates and may suggest
        // new ones; everyone may list projects in their departments.
        'templates.view',
        'templates.suggest',
        'projects.view',
    ];

    /** Actions any active Contributor / Knowledge Manager / Admin may do. */
    private const CONTRIBUTOR_UP = [
        'notes.create',
        'notes.update',
        'notes.delete',
        'files.create',
        'files.update',
        'files.delete',
        'documents.create',
        'documents.update',
    ];

    /** Read actions: allowed on archived content for people who had access. */
    private const READ_ACTIONS = [
        'notes.read',
        'files.read',
        'documents.read',
        'projects.view',
        'search.use',
        'departments.view',
    ];

    /**
     * The department scope a user may READ, as a flat id list — the
     * scope half of can() expressed for set-based queries (Phase 4:
     * the search authorization filter and the knowledge graph).
     *
     * Mirrors can()'s read scope exactly: the user's own department
     * (kept even when archived — its content stays read-only history
     * for its members) plus its ACTIVE sub-departments. Clearance is
     * NOT part of this list; callers combine it with the user's
     * clearance rank, exactly like can() combines scope + clearance.
     *
     * @return array<int, int>
     */
    public function accessibleDepartmentIds(User $user): array
    {
        if ($user->status !== User::STATUS_ACTIVE) {
            return [];
        }

        return $user->accessibleDepartmentIds();
    }

    public function can(?User $user, string $action, mixed $item = null): bool
    {
        if ($user === null || $user->status !== User::STATUS_ACTIVE) {
            return false;
        }

        if (! $this->roleAllows($user, $action)) {
            return false;
        }

        if ($item === null) {
            return true;
        }

        return $this->itemAllows($user, $action, $item);
    }

    private function roleAllows(User $user, string $action): bool
    {
        if (in_array($action, self::ADMIN_ONLY, true)) {
            return $user->role === User::ROLE_ADMIN;
        }

        if (in_array($action, self::ADMIN_OR_KM, true)) {
            return in_array($user->role, [User::ROLE_ADMIN, User::ROLE_KNOWLEDGE_MANAGER], true);
        }

        if (in_array($action, self::ANY_ACTIVE, true)) {
            return true;
        }

        if (in_array($action, self::CONTRIBUTOR_UP, true)) {
            return in_array($user->role, [
                User::ROLE_ADMIN,
                User::ROLE_KNOWLEDGE_MANAGER,
                User::ROLE_CONTRIBUTOR,
            ], true);
        }

        if (in_array($action, ['documents.review', 'documents.approve'], true)) {
            // Reviewer = Contributor/Manager + review capability. A Viewer
            // never receives the review capability alone.
            return $user->hasCapability(User::CAPABILITY_REVIEW);
        }

        if ($action === 'projects.manage') {
            return $user->role === User::ROLE_ADMIN
                || $user->role === User::ROLE_KNOWLEDGE_MANAGER
                || $user->hasCapability(User::CAPABILITY_MANAGE_PROJECTS);
        }

        // Unknown action: deny by default.
        return false;
    }

    private function itemAllows(User $user, string $action, mixed $item): bool
    {
        $departmentId = $this->itemValue($item, 'department_id');
        $level = $this->itemValue($item, 'confidentiality_level')
            ?? $this->itemValue($item, 'level')
            ?? User::CLEARANCE_INTERNAL;
        $state = $this->itemValue($item, 'status')
            ?? $this->itemValue($item, 'state');

        // Every content item has exactly one owning department. No scope,
        // no access — except read-only access to an archived department
        // for people who belonged to it before it was archived.
        if ($departmentId === null) {
            return false;
        }

        $department = Department::find($departmentId);
        if ($department === null) {
            return false;
        }

        $inScope = in_array((int) $departmentId, $user->accessibleDepartmentIds(), true);
        $isRead = in_array($action, self::READ_ACTIONS, true);

        // Content of an archived department is read-only history, even
        // for its own members: reads stay allowed, writes are denied.
        if ($department->isArchived() && ! $isRead) {
            return false;
        }

        if (! $inScope) {
            // Archived-department read access: the user's own (archived)
            // department keeps read-only access to its historical content.
            $hadAccess = $department->isArchived()
                && (int) $user->department_id === (int) $departmentId
                && $isRead;

            if (! $hadAccess) {
                return false;
            }
        }

        // Clearance must be >= the item's confidentiality level.
        $rank = User::CLEARANCE_RANK[$level] ?? null;
        if ($rank === null || $user->clearanceRank() < $rank) {
            return false;
        }

        // State: archived content is read-only; a document can only be
        // reviewed/approved while In Review and only edited while Draft.
        if ($state === 'archived' && ! $isRead) {
            return false;
        }

        if (in_array($action, ['documents.review', 'documents.approve'], true) && $state !== 'in_review') {
            return false;
        }

        if ($action === 'documents.update' && $state !== null && $state !== 'draft') {
            return false;
        }

        return true;
    }

    private function itemValue(mixed $item, string $key): mixed
    {
        if (is_array($item)) {
            return $item[$key] ?? null;
        }

        if (is_object($item)) {
            return $item->{$key} ?? null;
        }

        return null;
    }
}
