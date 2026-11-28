<?php

namespace App\Http\Resources;

use App\Models\Document;
use App\Services\DocumentService;
use App\Services\NoteService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A Managed Document. Detail responses carry the content, the version
 * lineage, and the plain-language status banner (DL-07); list responses
 * set `show_content = false` on the model to stay light.
 */
class DocumentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $detail = ($this->resource->show_content ?? true) !== false;

        return [
            'id' => $this->id,
            'title' => $this->title,
            'note_id' => $this->note_id,
            'author_id' => $this->author_id,
            'author_name' => $this->whenLoaded('author', fn () => $this->author?->full_name),
            'department_id' => $this->department_id,
            'department_name' => $this->whenLoaded('department', fn () => $this->department?->name),
            'project_id' => $this->project_id,
            'confidentiality_level' => $this->confidentiality_level,
            'status' => $this->status,
            'version_number' => $this->version_number,
            'supersedes_id' => $this->supersedes_id,
            'successor_id' => $this->when(isset($this->successor_id_value), fn () => $this->successor_id_value),
            'content' => $this->when($detail, function () use ($request) {
                $content = $this->content;
                $user = $request->user();
                if ($user !== null && is_array($content)) {
                    return app(NoteService::class)->resolveNoteLinksForReader($user, $content);
                }

                return $content;
            }),
            'plain_text' => $this->when($detail, fn () => $this->plain_text),
            'claimed_by' => $this->claimed_by,
            'claimed_by_name' => $this->whenLoaded('claimer', fn () => $this->claimer?->full_name),
            'claimed_at' => $this->claimed_at?->toISOString(),
            'submitted_at' => $this->submitted_at?->toISOString(),
            'decided_by' => $this->decided_by,
            'decided_by_name' => $this->whenLoaded('decider', fn () => $this->decider?->full_name),
            'decided_at' => $this->decided_at?->toISOString(),
            'rejection_reason' => $this->rejection_reason,
            'days_waiting' => $this->resource->daysWaiting(),
            'status_banner' => $this->when($detail, function () use ($request) {
                $rawLocale = $request->header('X-Locale')
                    ?? $request->query('locale')
                    ?? $request->user()?->preferences?->locale
                    ?? 'ar';
                $locale = str_starts_with(strtolower((string) $rawLocale), 'en') ? 'en' : 'ar';

                return app(DocumentService::class)->statusBanner($this->resource, $locale);
            }),
            'lineage' => $this->when($detail, fn () => collect($this->resource->lineage())->map(fn (Document $d) => [
                'id' => $d->id,
                'version_number' => $d->version_number,
                'status' => $d->status,
                'title' => $d->title,
            ])->all()),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
