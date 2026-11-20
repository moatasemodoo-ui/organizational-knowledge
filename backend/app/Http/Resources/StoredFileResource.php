<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StoredFileResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'original_name' => $this->original_name,
            'folder_path' => $this->folder_path,
            'department_id' => $this->department_id,
            'department_name' => $this->whenLoaded('department', fn () => $this->department?->name),
            'project_id' => $this->project_id,
            'owner_id' => $this->owner_id,
            'owner_name' => $this->whenLoaded('owner', fn () => $this->owner?->full_name),
            'confidentiality_level' => $this->confidentiality_level,
            'category' => $this->category,
            'size' => $this->size,
            'mime_type' => $this->mime_type,
            'extension' => $this->extension,
            'state' => $this->state,
            'preview_class' => $this->preview_class,
            // Phase 4: Tika extraction state; extraction_note carries
            // the message key the UI translates for no-text files
            // ("هذا الملف صورة، لا يمكن البحث داخل نصه").
            'extraction_status' => $this->extraction_status,
            'extraction_note' => $this->extraction_status === \App\Models\StoredFile::EXTRACTION_NO_TEXT
                ? \App\Models\StoredFile::NO_TEXT_MESSAGE_KEY
                : null,
            'versions_count' => $this->when(isset($this->versions_count), fn () => (int) $this->versions_count),
            'trashed_at' => $this->trashed_at?->toISOString(),
            'archived_at' => $this->archived_at?->toISOString(),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
