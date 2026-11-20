<?php

namespace Tests\Support;

use App\Services\MeilisearchClient;
use Illuminate\Support\Facades\Http;

/**
 * Phase 4 test support: the suite runs against the REAL local
 * Meilisearch (127.0.0.1:7700, dedicated `content_test` index) and the
 * REAL local Apache Tika server (127.0.0.1:8102) whenever they are up.
 * Tests that need a live service skip themselves when it is down —
 * the production code paths are identical either way (Tika and
 * Meilisearch are plain HTTP services), and CI-without-services still
 * exercises the fake/fallback paths.
 */
trait UsesDiscoveryServices
{
    protected function meilisearchHealthy(): bool
    {
        return app(MeilisearchClient::class)->healthy();
    }

    protected function requireMeilisearch(): void
    {
        if (! $this->meilisearchHealthy()) {
            $this->markTestSkipped('Local Meilisearch is not running on 127.0.0.1:7700.');
        }
    }

    protected function tikaHealthy(): bool
    {
        try {
            return Http::timeout(3)->get(config('search.tika_url').'/tika')->successful();
        } catch (\Throwable) {
            return false;
        }
    }

    protected function requireTika(): void
    {
        if (! $this->tikaHealthy()) {
            $this->markTestSkipped('Local Apache Tika server is not running on 127.0.0.1:8102.');
        }
    }

    /** Empty the test index so each test starts from a clean slate. */
    protected function flushSearchIndex(): void
    {
        if (! $this->meilisearchHealthy()) {
            return;
        }

        $client = app(MeilisearchClient::class);
        try {
            $client->ensureIndex(forceSettings: true);
            $client->clear();
        } catch (\Throwable) {
            // A following requireMeilisearch() will skip if truly down.
        }
    }
}
