<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One audit row (Module 7). The item's title is the snapshot stored in
 * `details` at write time (title/name keys) — the audit trail must keep
 * making sense even after the item itself is renamed or purged.
 */
class AuditLogResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $details = $this->details ?? [];

        return [
            'id' => $this->id,
            'actor_id' => $this->actor_id,
            'actor_name' => $this->whenLoaded('actor', fn () => $this->actor?->full_name),
            'action' => $this->action,
            'item_type' => $this->item_type,
            'item_id' => $this->item_id,
            'item_title' => $details['title'] ?? $details['name'] ?? null,
            'details' => $this->details,
            'ip_address' => $this->ip_address,
            'user_agent' => $this->user_agent,
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
