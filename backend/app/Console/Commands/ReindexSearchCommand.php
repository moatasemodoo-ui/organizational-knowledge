<?php

namespace App\Console\Commands;

use App\Services\SearchIndexService;
use Illuminate\Console\Command;

/**
 * Ops command: rebuild the Meilisearch content index from scratch
 * (PostgreSQL is the source of truth). Use after an index loss, a
 * Meilisearch upgrade, or bulk data changes made outside the API.
 */
class ReindexSearchCommand extends Command
{
    protected $signature = 'search:reindex-all';

    protected $description = 'Rebuild the unified search index from the database (eligible items only)';

    public function handle(SearchIndexService $index): int
    {
        try {
            $counts = $index->reindexAll();
        } catch (\Throwable $e) {
            $this->error('Reindex failed: '.$e->getMessage());

            return self::FAILURE;
        }

        $this->info(sprintf(
            'Search index rebuilt: %d notes, %d files, %d documents.',
            $counts['notes'],
            $counts['files'],
            $counts['documents'],
        ));

        return self::SUCCESS;
    }
}
