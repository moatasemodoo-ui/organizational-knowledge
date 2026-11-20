<?php

namespace App\Services;

use App\Models\Document;
use App\Models\Note;
use App\Models\StoredFile;
use App\Models\User;
use Illuminate\Support\Facades\Log;

/**
 * Builds and maintains the unified Meilisearch content index
 * (Phase 4, Module 4 — SE requirements).
 *
 * ONE index, three item types, documents shaped:
 *   id: "note:{id}" | "file:{id}" | "document:{id}"  (Meilisearch ids
 *       may not contain ":", so the stored primary key uses "note-1"
 *       style and the type/id travel as fields)
 *   type, title, body, tags[], department_id, project_id, author_id,
 *   confidentiality_rank (0 public, 1 internal, 2 confidential),
 *   updated_at (+ updated_at_ts for sorting).
 *
 * ELIGIBILITY — an item is indexed ONLY when a searcher may find it:
 *   notes:     has a saved version and is not trashed (drafts NEVER)
 *   files:     state Available or Archived
 *   documents: status Approved or Archived
 * Anything else is REMOVED from the index. Authorization itself is NOT
 * baked into the index: every query filters by the caller's department
 * scope + clearance (see SearchService), so one index serves everyone.
 *
 * Indexing is best-effort: a Meilisearch outage logs a warning and the
 * user's request proceeds (the item is picked up by the next sync or
 * by `search:reindex-all`). Indexing NEVER fails a user request.
 */
class SearchIndexService
{
    /** The index + settings are ensured once per process, not per item. */
    private bool $indexReady = false;

    public function __construct(private MeilisearchClient $meilisearch)
    {
    }

    private function ensureReady(): void
    {
        if (! $this->indexReady) {
            $this->meilisearch->ensureIndex();
            $this->indexReady = true;
        }
    }

    public static function key(string $type, int $id): string
    {
        return $type.'-'.$id;
    }

    // -----------------------------------------------------------------
    // Document builders — null means "must not be in the index".
    // -----------------------------------------------------------------

    /** @return array<string, mixed>|null */
    public function documentForNote(Note $note): ?array
    {
        if ($note->isTrashed()) {
            return null;
        }

        // Searchable text = the latest SAVED version only. A note with
        // nothing but a draft (or no versions at all) is invisible.
        $version = $note->versions()->orderByDesc('version_number')->first();
        if ($version === null) {
            return null;
        }

        return [
            'id' => self::key('note', $note->id),
            'type' => 'note',
            'item_id' => $note->id,
            'title' => $note->title,
            'body' => (string) ($version->plain_text ?? ''),
            'tags' => $note->tags()->pluck('name')->all(),
            'department_id' => (int) $note->department_id,
            'project_id' => $note->project_id !== null ? (int) $note->project_id : null,
            'author_id' => (int) $note->owner_id,
            'confidentiality_rank' => User::CLEARANCE_RANK[$note->confidentiality_level] ?? 1,
            'confidentiality_level' => $note->confidentiality_level,
            'extraction_status' => null,
            'updated_at' => $note->updated_at?->toISOString(),
            'updated_at_ts' => $note->updated_at?->timestamp ?? 0,
        ];
    }

    /** @return array<string, mixed>|null */
    public function documentForFile(StoredFile $file): ?array
    {
        if (! in_array($file->state, [StoredFile::STATE_AVAILABLE, StoredFile::STATE_ARCHIVED], true)) {
            return null;
        }

        return [
            'id' => self::key('file', $file->id),
            'type' => 'file',
            'item_id' => $file->id,
            'title' => $file->original_name,
            'body' => (string) ($file->extracted_text ?? ''),
            'tags' => [],
            'department_id' => (int) $file->department_id,
            'project_id' => $file->project_id !== null ? (int) $file->project_id : null,
            'author_id' => (int) $file->owner_id,
            'confidentiality_rank' => User::CLEARANCE_RANK[$file->confidentiality_level] ?? 1,
            'confidentiality_level' => $file->confidentiality_level,
            'extraction_status' => $file->extraction_status,
            'updated_at' => $file->updated_at?->toISOString(),
            'updated_at_ts' => $file->updated_at?->timestamp ?? 0,
        ];
    }

    /** @return array<string, mixed>|null */
    public function documentForDocument(Document $document): ?array
    {
        if (! in_array($document->status, [Document::STATUS_APPROVED, Document::STATUS_ARCHIVED], true)) {
            return null;
        }

        return [
            'id' => self::key('document', $document->id),
            'type' => 'document',
            'item_id' => $document->id,
            'title' => $document->title,
            'body' => (string) ($document->plain_text ?? ''),
            'tags' => [],
            'department_id' => (int) $document->department_id,
            'project_id' => $document->project_id !== null ? (int) $document->project_id : null,
            'author_id' => (int) $document->author_id,
            'confidentiality_rank' => User::CLEARANCE_RANK[$document->confidentiality_level] ?? 1,
            'confidentiality_level' => $document->confidentiality_level,
            'extraction_status' => null,
            'updated_at' => $document->updated_at?->toISOString(),
            'updated_at_ts' => $document->updated_at?->timestamp ?? 0,
        ];
    }

    // -----------------------------------------------------------------
    // Sync entry points (called via SyncSearchIndexJob from services).
    // -----------------------------------------------------------------

    public function syncNote(int $noteId): void
    {
        $note = Note::with('tags')->find($noteId);
        $this->sync('note', $noteId, $note !== null ? $this->documentForNote($note) : null);
    }

    public function syncFile(int $fileId): void
    {
        $file = StoredFile::find($fileId);
        $this->sync('file', $fileId, $file !== null ? $this->documentForFile($file) : null);
    }

    public function syncDocument(int $documentId): void
    {
        $document = Document::find($documentId);
        $this->sync('document', $documentId, $document !== null ? $this->documentForDocument($document) : null);
    }

    public function removeItem(string $type, int $id): void
    {
        try {
            $this->meilisearch->delete(self::key($type, $id));
        } catch (\Throwable $e) {
            Log::warning('search index remove failed', ['type' => $type, 'id' => $id, 'error' => $e->getMessage()]);
        }
    }

    /** @param array<string, mixed>|null $document */
    private function sync(string $type, int $id, ?array $document): void
    {
        try {
            if ($document === null) {
                $this->meilisearch->delete(self::key($type, $id));
            } else {
                $this->ensureReady();
                $this->meilisearch->upsert([$document]);
            }
        } catch (\Throwable $e) {
            Log::warning('search index sync failed', ['type' => $type, 'id' => $id, 'error' => $e->getMessage()]);
        }
    }

    // -----------------------------------------------------------------
    // Full rebuild (artisan search:reindex-all).
    // -----------------------------------------------------------------

    /**
     * Clear the index and refill it with every currently eligible item.
     *
     * @return array{notes: int, files: int, documents: int}
     *
     * @throws \RuntimeException when Meilisearch is unreachable.
     */
    public function reindexAll(): array
    {
        $this->meilisearch->ensureIndex(forceSettings: true);
        $this->indexReady = true;
        $this->meilisearch->clear();

        $counts = ['notes' => 0, 'files' => 0, 'documents' => 0];
        $batch = [];

        $flush = function () use (&$batch) {
            if ($batch !== []) {
                $this->meilisearch->upsert($batch);
                $batch = [];
            }
        };

        Note::with('tags')->whereNull('trashed_at')->chunkById(200, function ($notes) use (&$counts, &$batch, $flush) {
            foreach ($notes as $note) {
                $doc = $this->documentForNote($note);
                if ($doc !== null) {
                    $batch[] = $doc;
                    $counts['notes']++;
                    if (count($batch) >= 500) {
                        $flush();
                    }
                }
            }
        });

        StoredFile::whereIn('state', [StoredFile::STATE_AVAILABLE, StoredFile::STATE_ARCHIVED])
            ->chunkById(200, function ($files) use (&$counts, &$batch, $flush) {
                foreach ($files as $file) {
                    $doc = $this->documentForFile($file);
                    if ($doc !== null) {
                        $batch[] = $doc;
                        $counts['files']++;
                        if (count($batch) >= 500) {
                            $flush();
                        }
                    }
                }
            });

        Document::whereIn('status', [Document::STATUS_APPROVED, Document::STATUS_ARCHIVED])
            ->chunkById(200, function ($documents) use (&$counts, &$batch, $flush) {
                foreach ($documents as $document) {
                    $doc = $this->documentForDocument($document);
                    if ($doc !== null) {
                        $batch[] = $doc;
                        $counts['documents']++;
                        if (count($batch) >= 500) {
                            $flush();
                        }
                    }
                }
            });

        $flush();

        return $counts;
    }
}
