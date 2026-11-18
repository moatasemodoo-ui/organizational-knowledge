<?php

namespace App\Services;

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
 *   4. the item's current state allows the action (e.g. only a Draft
 *      can be sent for review; an Approved document is never edited).
 *
 * Phase 0 status: STUB. There are no users, roles, departments, or
 * items yet, so every check returns false (deny by default — the safe
 * failure mode). Phase 1 (Access) implements the real rule here, and
 * every module built after that calls this function.
 *
 * @param  User|null  $user   The acting user (null = not logged in).
 * @param  string     $action One of the action names defined in Phase 1,
 *                            e.g. 'notes.create', 'documents.review'.
 * @param  mixed|null $item   The note / file / document being acted on,
 *                            or null for actions without an item.
 */
class AuthorizationService
{
    public function can(?User $user, string $action, mixed $item = null): bool
    {
        // Phase 0 stub — deny everything until Phase 1 implements the rule.
        // Deny-by-default: a missing rule must never accidentally allow.
        return false;
    }
}
