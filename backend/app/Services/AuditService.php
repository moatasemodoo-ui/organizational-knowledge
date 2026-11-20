<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\Request;

/**
 * Writes audit rows. Append-only: this is the ONLY place that creates
 * audit_logs rows, and it only ever inserts — nothing updates or deletes
 * them. Phase 1 records change-events only (never reads or searches).
 */
class AuditService
{
    public function record(
        ?User $actor,
        string $action,
        ?string $itemType = null,
        mixed $itemId = null,
        array $details = [],
        ?Request $request = null,
    ): AuditLog {
        return AuditLog::create([
            'actor_id' => $actor?->id,
            'action' => $action,
            'item_type' => $itemType,
            'item_id' => $itemId !== null ? (int) $itemId : null,
            'details' => $details === [] ? null : $details,
            'ip_address' => $request?->ip(),
            'user_agent' => $request?->userAgent(),
        ]);
    }
}
