<?php

namespace App\Jobs;

use App\Services\SearchIndexService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/**
 * Phase 4 — keep the Meilisearch content index in step with one item.
 *
 * Dispatched by the note / file / document services whenever an item
 * changes in a way that can affect search eligibility or content
 * (version saved, state transition, trash, level change…). The job
 * reloads the item and lets SearchIndexService decide: index it or
 * remove it. SearchIndexService never throws (indexing is
 * best-effort), so this job cannot fail a user request.
 */
class SyncSearchIndexJob implements ShouldQueue
{
    use Queueable;

    /** @param string $type note|file|document */
    public function __construct(
        public string $type,
        public int $itemId,
    ) {
    }

    public function handle(SearchIndexService $index): void
    {
        match ($this->type) {
            'note' => $index->syncNote($this->itemId),
            'file' => $index->syncFile($this->itemId),
            'document' => $index->syncDocument($this->itemId),
            default => null,
        };
    }
}
