<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Thin client for the Apache Tika server (Phase 4, Module 4).
 *
 * Tika's REST contract: PUT the raw bytes to {TIKA_URL}/tika with the
 * file's content type; the response body is the extracted plain text.
 * NO OCR is configured or ever will be (product decision): a scanned
 * image simply yields no text.
 */
class TikaClient
{
    /**
     * Extract plain text from raw file bytes.
     *
     * @throws RuntimeException when Tika is unreachable or errors —
     *         the caller (the extraction job) decides about retries.
     */
    public function extract(string $bytes, ?string $mimeType = null): string
    {
        $url = config('search.tika_url').'/tika';

        // Accept: text/plain is essential — without it Tika answers
        // with its XHTML wrapper (metadata + markup), not the text.
        $request = Http::timeout((int) config('search.tika_timeout', 120))
            ->withHeaders(['Accept' => 'text/plain'])
            ->withBody($bytes, $mimeType ?: 'application/octet-stream');

        $response = $request->put($url);

        if (! $response->successful()) {
            throw new RuntimeException('Tika answered HTTP '.$response->status());
        }

        return (string) $response->body();
    }
}
