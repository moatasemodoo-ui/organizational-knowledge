<?php

return [

    /*
    |--------------------------------------------------------------------------
    | File management (Module 3)
    |--------------------------------------------------------------------------
    | Max size per file, in megabytes. Configurable via FILES_MAX_MB
    | (Simplified Requirements: 100 MB default, set by the administrator).
    */
    'max_mb' => (int) env('FILES_MAX_MB', 100),

    /*
    | Virus scan (ClamAV) runs BEFORE a file becomes Available. When the
    | scan cannot run, the file stays in "checking" — it never becomes
    | available silently. Only local/testing environments may set
    | FILES_SCAN_REQUIRED=false to develop without a clamd; production
    | keeps the default true.
    */
    'scan_required' => filter_var(env('FILES_SCAN_REQUIRED', true), FILTER_VALIDATE_BOOL),
    'clamav_host' => env('CLAMAV_HOST', 'clamav'),
    'clamav_port' => (int) env('CLAMAV_PORT', 3310),
    'clamav_timeout' => (int) env('CLAMAV_TIMEOUT', 30),

    /*
    | Blocked extensions are rejected at upload with a plain reason —
    | executables and scripts must never enter the vault.
    */
    'blocked_extensions' => [
        'exe', 'bat', 'cmd', 'sh', 'bash', 'msi', 'com', 'scr', 'ps1',
        'vbs', 'js', 'jar', 'dll', 'app', 'dmg', 'deb', 'rpm', 'run',
    ],

    /*
    | Preview classes (user-facing): "preview" = preview + searchable,
    | "download" = download only, "blocked" = never accepted.
    */
    'preview_extensions' => ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'txt', 'md'],
    'download_extensions' => [
        'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp',
        'zip', 'csv', 'rtf', 'mp3', 'mp4', 'wav',
    ],

    /*
    | Phase 4 — extensions Apache Tika extracts text from when a file
    | becomes Available: office documents, PDFs and plain-text formats,
    | plus images (Tika reads an image's embedded text/metadata; a pure
    | photo or scanned page yields NO text → extraction_status no_text —
    | OCR is never used, by product decision). Anything else (archives,
    | audio, video) is extraction_status unsupported and skipped.
    */
    'extractable_extensions' => [
        'pdf',
        'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
        'odt', 'ods', 'odp', 'rtf', 'csv', 'txt', 'md', 'html', 'htm',
        'png', 'jpg', 'jpeg', 'gif', 'webp',
    ],

    /* Business categories — a fixed list of 7 (Module 3). */
    'categories' => ['report', 'contract', 'guide', 'form', 'image', 'code', 'other'],

    /* Days a trashed file is kept before the purge command removes it. */
    'trash_days' => 30,
];
