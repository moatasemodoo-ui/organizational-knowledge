<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Discovery (Module 4 — Search, Module 8 — Knowledge Graph)
    |--------------------------------------------------------------------------
    | Meilisearch holds the unified content index; PostgreSQL stays the
    | source of truth and the fallback when Meilisearch is unreachable
    | (the search API then answers with degraded=true and the same
    | authorization filter applied in SQL).
    */

    // Base URL of the Meilisearch HTTP API (no trailing slash).
    'meilisearch_url' => rtrim((string) env('MEILISEARCH_URL', env('MEILISEARCH_HOST', 'http://127.0.0.1:7700')), '/'),

    // Master key (empty in local dev without a key).
    'meilisearch_key' => env('MEILISEARCH_KEY', ''),

    // The ONE unified index for notes + files + documents.
    'meilisearch_index' => env('MEILISEARCH_INDEX', 'content'),

    // Base URL of the Apache Tika server (PUT /tika returns plain text).
    'tika_url' => rtrim((string) env('TIKA_URL', env('TIKA_HOST', 'http://127.0.0.1:8102')), '/'),

    // HTTP timeouts (seconds) — search must never hang a page.
    'meilisearch_timeout' => (int) env('MEILISEARCH_TIMEOUT', 5),
    'tika_timeout' => (int) env('TIKA_TIMEOUT', 120),

    // Search results per page.
    'page_size' => 20,

    // Hard cap of nodes in one knowledge-graph response (KG requirement).
    'graph_max_nodes' => 100,
];
