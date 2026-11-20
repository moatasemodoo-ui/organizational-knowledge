<?php

namespace App\Jobs;

use App\Models\StoredFile;
use App\Services\TikaClient;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

/**
 * Phase 4 — extract a file's inner text with Apache Tika so unified
 * search can find words inside PDF / Word / Excel / PowerPoint files.
 *
 * Dispatched when a file becomes Available (and when an Archived file
 * still lacks text). Outcomes land on files.extraction_status:
 *   done        — text stored in extracted_text; the file is reindexed
 *   no_text     — Tika found no text (a scanned image / photo). The UI
 *                 shows "هذا الملف صورة، لا يمكن البحث داخل نصه".
 *                 NO OCR is ever attempted (product decision).
 *   unsupported — the type carries no extractable text; Tika not called
 *   failed      — Tika unreachable after retries; the file itself
 *                 stays Available, only its inner text is missing
 *
 * Retry policy: transport failures rethrow so the queue retries with
 * backoff (tries=3). On the SYNC queue (local dev / tests) a rethrow
 * would surface inside the uploader's request, so there the first
 * failure settles as `failed` immediately — same end state, no 500.
 */
class ExtractFileTextJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    /** @var array<int, int> */
    public array $backoff = [10, 30, 60];

    public function __construct(public int $fileId)
    {
    }

    public function handle(TikaClient $tika): void
    {
        $file = StoredFile::find($this->fileId);

        if ($file === null
            || ! in_array($file->state, [StoredFile::STATE_AVAILABLE, StoredFile::STATE_ARCHIVED], true)) {
            return; // gone or no longer settled — nothing to extract
        }

        if (! in_array($file->extension, (array) config('files.extractable_extensions', []), true)) {
            $file->update(['extraction_status' => StoredFile::EXTRACTION_UNSUPPORTED]);

            return;
        }

        try {
            $bytes = Storage::disk($file->disk)->get($file->storagePath());
            $text = $tika->extract((string) $bytes, $file->mime_type);
        } catch (\Throwable $e) {
            if ($this->attempts() >= $this->tries || config('queue.default') === 'sync') {
                Log::warning('file text extraction failed permanently', [
                    'file_id' => $file->id,
                    'error' => $e->getMessage(),
                ]);
                $file->update(['extraction_status' => StoredFile::EXTRACTION_FAILED]);

                return;
            }

            throw $e; // let the queue retry with backoff
        }

        $text = trim($text);

        if ($text === '') {
            // A picture, not a document: no text layer to search.
            $file->update([
                'extracted_text' => null,
                'extraction_status' => StoredFile::EXTRACTION_NO_TEXT,
            ]);
        } else {
            $file->update([
                'extracted_text' => mb_substr($text, 0, 2_000_000),
                'extraction_status' => StoredFile::EXTRACTION_DONE,
            ]);
        }

        // The searchable body changed — refresh the index entry.
        SyncSearchIndexJob::dispatch('file', $file->id);
    }

    /** Last-resort failure (queue gave up): never leave it "pending". */
    public function failed(\Throwable $exception): void
    {
        StoredFile::whereKey($this->fileId)->update([
            'extraction_status' => StoredFile::EXTRACTION_FAILED,
        ]);
    }
}
