<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Thin client for the Meilisearch HTTP API (Phase 4, Module 4).
 *
 * Deliberately NOT Laravel Scout: the index holds three item types in
 * ONE index with a custom document shape, and every query must carry
 * the server-side authorization filter (department scope + clearance)
 * — direct HTTP keeps both explicit and testable.
 *
 * Every method throws RuntimeException when Meilisearch is unreachable
 * or errors; callers decide what that means (indexing logs and moves
 * on; search falls back to PostgreSQL with degraded=true).
 */
class MeilisearchClient
{
    public function baseUrl(): string
    {
        return (string) config('search.meilisearch_url');
    }

    public function indexName(): string
    {
        return (string) config('search.meilisearch_index', 'content');
    }

    /** True when the /health endpoint answers "available". */
    public function healthy(): bool
    {
        try {
            $response = $this->request()->get($this->baseUrl().'/health');

            return $response->successful()
                && ($response->json('status') === 'available');
        } catch (\Throwable) {
            return false;
        }
    }

    /**
     * Create the index when missing and (re)apply its settings:
     * authorization + filter fields are filterable, updated_at is
     * sortable (recency tie-break), title/body/tags are searchable.
     */
    public function ensureIndex(bool $forceSettings = false): void
    {
        $name = $this->indexName();

        $existing = $this->request()->get($this->baseUrl().'/indexes/'.$name);
        if ($existing->status() === 404) {
            $created = $this->request()->post($this->baseUrl().'/indexes', [
                'uid' => $name,
                'primaryKey' => 'id',
            ]);
            $this->assertOk($created, 'create index');
            $this->waitForTask($created->json('taskUid'));
        } elseif (! $existing->successful()) {
            throw new RuntimeException('Meilisearch index lookup failed: HTTP '.$existing->status());
        } elseif (! $forceSettings) {
            // Index exists: its settings were applied at creation (or
            // by search:reindex-all, which forces them) — skip the
            // re-apply so per-request syncs stay cheap.
            return;
        }

        $settings = $this->request()->patch($this->baseUrl().'/indexes/'.$name.'/settings', [
            'searchableAttributes' => ['title', 'body', 'tags'],
            'filterableAttributes' => [
                'type', 'department_id', 'project_id', 'tags',
                'author_id', 'confidentiality_rank', 'updated_at_ts',
            ],
            'sortableAttributes' => ['updated_at_ts'],
        ]);
        $this->assertOk($settings, 'update settings');
        $this->waitForTask($settings->json('taskUid'));
    }

    /** @param array<int, array<string, mixed>> $documents */
    public function upsert(array $documents): void
    {
        if ($documents === []) {
            return;
        }

        $response = $this->request()->put(
            $this->baseUrl().'/indexes/'.$this->indexName().'/documents',
            $documents,
        );
        $this->assertOk($response, 'upsert documents');
        $this->waitForTask($response->json('taskUid'));
    }

    public function delete(string $documentId): void
    {
        $response = $this->request()->delete(
            $this->baseUrl().'/indexes/'.$this->indexName().'/documents/'.rawurlencode($documentId),
        );
        // Deleting a document that was never indexed is fine (404 from
        // the task, not the request); only transport/HTTP errors count.
        if ($response->status() >= 500) {
            throw new RuntimeException('Meilisearch delete failed: HTTP '.$response->status());
        }
        $this->waitForTask($response->json('taskUid'));
    }

    /** Delete every document (used by search:reindex-all before refilling). */
    public function clear(): void
    {
        $response = $this->request()->delete(
            $this->baseUrl().'/indexes/'.$this->indexName().'/documents',
        );
        $this->assertOk($response, 'clear documents');
        $this->waitForTask($response->json('taskUid'));
    }

    /**
     * Run a search and return the raw Meilisearch response array
     * (hits carry _formatted with <em> highlights).
     *
     * @param array<string, mixed> $params
     * @return array<string, mixed>
     */
    public function search(array $params): array
    {
        $response = $this->request()->post(
            $this->baseUrl().'/indexes/'.$this->indexName().'/search',
            $params,
        );
        $this->assertOk($response, 'search');

        return (array) $response->json();
    }

    private function request(): \Illuminate\Http\Client\PendingRequest
    {
        $request = Http::timeout((int) config('search.meilisearch_timeout', 5))
            ->acceptJson();

        $key = (string) config('search.meilisearch_key', '');
        if ($key !== '') {
            $request = $request->withToken($key);
        }

        return $request;
    }

    private function assertOk(\Illuminate\Http\Client\Response $response, string $what): void
    {
        if (! $response->successful()) {
            throw new RuntimeException(
                'Meilisearch '.$what.' failed: HTTP '.$response->status().' '.$response->body(),
            );
        }
    }

    /** Index writes are async in Meilisearch — wait so callers (and tests) see a settled index. */
    private function waitForTask(mixed $taskUid, int $timeoutMs = 10000): void
    {
        if ($taskUid === null) {
            return;
        }

        $deadline = microtime(true) + ($timeoutMs / 1000);
        do {
            $response = $this->request()->get($this->baseUrl().'/tasks/'.$taskUid);
            $status = $response->json('status');
            if ($status === 'succeeded') {
                return;
            }
            if ($status === 'failed' || $status === 'canceled') {
                throw new RuntimeException(
                    'Meilisearch task '.$taskUid.' '.$status.': '.json_encode($response->json('error')),
                );
            }
            usleep(100_000);
        } while (microtime(true) < $deadline);

        throw new RuntimeException('Meilisearch task '.$taskUid.' did not finish in time');
    }
}
