<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class NoteResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'department_id' => $this->department_id,
            'department_name' => $this->whenLoaded('department', fn () => $this->department?->name),
            'project_id' => $this->project_id,
            'owner_id' => $this->owner_id,
            'owner_name' => $this->whenLoaded('owner', fn () => $this->owner?->full_name),
            'confidentiality_level' => $this->confidentiality_level,
            'content' => $this->when($this->showContent(), fn () => $this->content),
            'plain_text' => $this->when($this->showContent(), fn () => $this->plain_text),
            'tags' => $this->whenLoaded('tags', fn () => $this->tags->pluck('name')->all()),
            'aliases' => $this->whenLoaded('aliases', fn () => $this->aliases->pluck('title')->all()),
            'alias_items' => $this->whenLoaded('aliases', fn () => $this->aliases->map(fn ($a) => [
                'id' => $a->id,
                'title' => $a->title,
                'created_at' => $a->created_at?->toISOString(),
            ])->values()->all()),
            'backlinks' => $this->when(isset($this->backlinks_payload), fn () => $this->backlinks_payload),
            'backlinks_count' => $this->when(isset($this->backlinks_payload), fn () => count($this->backlinks_payload)),
            'versions_count' => $this->when(isset($this->versions_count), fn () => (int) $this->versions_count),
            'draft' => $this->when(isset($this->draft_payload), fn () => $this->draft_payload),
            'trashed_at' => $this->trashed_at?->toISOString(),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }

    private function showContent(): bool
    {
        // List endpoints set show_content = false on the model to keep
        // payloads light; single-note responses include the document.
        return ($this->resource->show_content ?? true) !== false;
    }
}
