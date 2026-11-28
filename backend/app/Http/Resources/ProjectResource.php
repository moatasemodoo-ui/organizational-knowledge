<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProjectResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'description' => $this->description,
            'department_id' => $this->department_id,
            'department_name' => $this->whenLoaded('department', fn () => $this->department?->name),
            'owner_id' => $this->owner_id,
            'owner_name' => $this->whenLoaded('owner', fn () => $this->owner?->full_name),
            'confidentiality_level' => $this->confidentiality_level ?? User::CLEARANCE_INTERNAL,
            'status' => $this->isArchived() ? 'archived' : 'active',
            'notes_count' => $this->whenCounted('notes'),
            'files_count' => $this->whenCounted('files'),
            'documents_count' => $this->whenCounted('documents'),
            'archived_at' => $this->archived_at?->toISOString(),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
