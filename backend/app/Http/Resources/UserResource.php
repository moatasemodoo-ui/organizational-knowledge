<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public shape of a user. Never includes the password hash, tokens,
 * or failure counters — those stay server-side.
 */
class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'username' => $this->username,
            'full_name' => $this->full_name,
            'phone' => $this->phone,
            'role' => $this->role,
            'capabilities' => $this->whenLoaded('capabilities', fn () => $this->capabilities->pluck('capability')->all(), $this->capabilityNames()),
            'department_id' => $this->department_id,
            'department_name' => $this->whenLoaded('department', fn () => $this->department?->name),
            'last_department_id' => $this->last_department_id,
            'clearance' => $this->clearance,
            'status' => $this->status,
            'must_change_password' => (bool) $this->must_change_password,
            // Module 12 display preferences — the client seeds its
            // preferences store from GET /auth/me (this resource).
            'preferences' => ($this->preferences ?? \App\Models\UserPreference::defaultsFor($this->resource))
                ->toDisplayArray(),
        ];
    }
}
