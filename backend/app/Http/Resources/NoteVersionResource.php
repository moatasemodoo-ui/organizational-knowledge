<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class NoteVersionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'note_id' => $this->note_id,
            'version_number' => $this->version_number,
            'title' => $this->title,
            'content' => $this->content,
            'plain_text' => $this->plain_text,
            'change_note' => $this->change_note,
            'created_by' => $this->created_by,
            'created_by_name' => $this->whenLoaded('creator', fn () => $this->creator?->full_name),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
