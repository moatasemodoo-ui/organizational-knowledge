<?php

namespace App\Services;

use App\Models\Document;
use App\Models\Note;
use App\Models\StoredFile;
use App\Models\User;
use Illuminate\Support\Facades\Log;

/**
 * Unified authorized search (Phase 4, Module 4 — SE-01..SE-05).
 *
 * THE HARD RULE: authorization is applied ON EVERY QUERY, server-side.
 * The Meilisearch filter carries the caller's department scope
 * (AuthorizationService::accessibleDepartmentIds) AND clearance rank,
 * so an unauthorized item can never appear — no title, no snippet, no
 * facet, and not even in the total. The PostgreSQL fallback applies
 * the SAME filter in SQL and flags the answer degraded=true.
 *
 * Indexed content only: notes with a saved version, Available/Archived
 * files, Approved/Archived documents (see SearchIndexService).
 */
class SearchService
{
    public function __construct(
        private MeilisearchClient $meilisearch,
        private AuthorizationService $authz,
    ) {
    }

    /**
     * @param array{q?: string, type?: ?string, department_id?: ?int, project_id?: ?int, tag?: ?string, author_id?: ?int, from?: ?string, to?: ?string, page?: int} $params
     * @return array{data: array<int, array<string, mixed>>, total: int, page: int, per_page: int, degraded: bool}
     */
    public function search(User $user, array $params): array
    {
        $page = max(1, (int) ($params['page'] ?? 1));
        $perPage = (int) config('search.page_size', 20);
        $q = trim((string) ($params['q'] ?? ''));
        $hasFilter = ! empty($params['department_id'])
            || ! empty($params['project_id'])
            || ! empty($params['tag'])
            || ! empty($params['type'])
            || ! empty($params['from'])
            || ! empty($params['to']);

        if ($q === '' && ! $hasFilter) {
            // No query and no filter — the UI shows guidance instead.
            return ['data' => [], 'total' => 0, 'page' => $page, 'per_page' => $perPage, 'degraded' => false];
        }

        $departmentIds = $this->authz->accessibleDepartmentIds($user);
        if ($departmentIds === []) {
            return ['data' => [], 'total' => 0, 'page' => $page, 'per_page' => $perPage, 'degraded' => false];
        }

        try {
            return $this->searchMeilisearch($user, $params, $departmentIds, $page, $perPage);
        } catch (\Throwable $e) {
            Log::warning('search fell back to PostgreSQL', ['error' => $e->getMessage()]);

            return $this->searchDatabase($user, $params, $departmentIds, $page, $perPage);
        }
    }

    // -----------------------------------------------------------------
    // Meilisearch path
    // -----------------------------------------------------------------

    private function searchMeilisearch(User $user, array $params, array $departmentIds, int $page, int $perPage): array
    {
        $filter = $this->buildFilter($user, $params, $departmentIds);

        $result = $this->meilisearch->search([
            'q' => (string) ($params['q'] ?? ''),
            'filter' => $filter,
            'limit' => $perPage,
            'offset' => ($page - 1) * $perPage,
            'attributesToHighlight' => ['title', 'body'],
            'highlightPreTag' => '<em>',
            'highlightPostTag' => '</em>',
            'attributesToCrop' => ['body'],
            'cropLength' => 220,
            // No explicit sort: Meilisearch's relevance ranking rules
            // (words → typo tolerance → proximity → attribute) decide,
            // as the SE requirements ask for relevance-first results.
        ]);

        $data = [];
        foreach ((array) ($result['hits'] ?? []) as $hit) {
            $data[] = [
                'type' => $hit['type'],
                'id' => (int) $hit['item_id'],
                'title' => $hit['title'],
                'snippet' => (string) (($hit['_formatted']['body'] ?? '') ?: ($hit['_formatted']['title'] ?? '')),
                'department_id' => (int) $hit['department_id'],
                'project_id' => $hit['project_id'] !== null ? (int) $hit['project_id'] : null,
                'author_id' => (int) $hit['author_id'],
                'confidentiality_level' => $hit['confidentiality_level'],
                'updated_at' => $hit['updated_at'] ?? null,
                'extraction_note' => ($hit['type'] === 'file' && ($hit['extraction_status'] ?? null) === StoredFile::EXTRACTION_NO_TEXT)
                    ? StoredFile::NO_TEXT_MESSAGE_KEY
                    : null,
            ];
        }

        return [
            'data' => $data,
            'total' => (int) ($result['estimatedTotalHits'] ?? count($data)),
            'page' => $page,
            'per_page' => $perPage,
            'degraded' => false,
        ];
    }

    /** Meilisearch filter string — authorization FIRST, then the user's filters. */
    private function buildFilter(User $user, array $params, array $departmentIds): string
    {
        $parts = [
            'department_id IN ['.implode(', ', array_map('intval', $departmentIds)).']',
            'confidentiality_rank <= '.$user->clearanceRank(),
        ];

        if (! empty($params['type'])) {
            $parts[] = 'type = '.json_encode((string) $params['type']);
        }
        if (! empty($params['department_id'])) {
            $parts[] = 'department_id = '.(int) $params['department_id'];
        }
        if (! empty($params['project_id'])) {
            $parts[] = 'project_id = '.(int) $params['project_id'];
        }
        if (! empty($params['tag'])) {
            $parts[] = 'tags = '.json_encode((string) $params['tag']);
        }
        if (! empty($params['author_id'])) {
            $parts[] = 'author_id = '.(int) $params['author_id'];
        }
        if (! empty($params['from'])) {
            $parts[] = 'updated_at_ts >= '.strtotime((string) $params['from']);
        }
        if (! empty($params['to'])) {
            $parts[] = 'updated_at_ts <= '.(strtotime((string) $params['to'].' 23:59:59') ?: strtotime((string) $params['to']));
        }

        return implode(' AND ', $parts);
    }

    // -----------------------------------------------------------------
    // PostgreSQL fallback (degraded) — same authorization, in SQL.
    // -----------------------------------------------------------------

    private function searchDatabase(User $user, array $params, array $departmentIds, int $page, int $perPage): array
    {
        $q = (string) $params['q'];
        $like = '%'.str_replace(['%', '_'], ['\\%', '\\_'], $q).'%';
        $rank = $user->clearanceRank();
        $types = ! empty($params['type']) ? [(string) $params['type']] : ['note', 'file', 'document'];
        $results = [];

        $applyCommon = function ($query) use ($params, $departmentIds) {
            $query->whereIn('department_id', $departmentIds);
            if (! empty($params['department_id'])) {
                $query->where('department_id', (int) $params['department_id']);
            }
            if (! empty($params['project_id'])) {
                $query->where('project_id', (int) $params['project_id']);
            }
            if (! empty($params['from'])) {
                $query->where('updated_at', '>=', $params['from']);
            }
            if (! empty($params['to'])) {
                $query->where('updated_at', '<=', $params['to'].' 23:59:59');
            }

            return $query;
        };

        $levelsUpTo = array_keys(array_filter(
            User::CLEARANCE_RANK,
            fn (int $r) => $r <= $rank,
        ));

        if (in_array('note', $types, true)) {
            $query = Note::query()
                ->whereNull('trashed_at')
                ->whereIn('confidentiality_level', $levelsUpTo)
                ->whereHas('versions')
                ->where(function ($w) use ($like) {
                    $w->where('title', 'like', $like)->orWhere('plain_text', 'like', $like);
                });
            if (! empty($params['author_id'])) {
                $query->where('owner_id', (int) $params['author_id']);
            }
            if (! empty($params['tag'])) {
                $query->whereHas('tags', fn ($t) => $t->where('name', $params['tag']));
            }
            foreach ($applyCommon($query)->get() as $note) {
                $results[] = $this->fallbackItem('note', $note->id, $note->title, (string) $note->plain_text, $note, $q);
            }
        }

        if (in_array('file', $types, true) && empty($params['tag'])) {
            $query = StoredFile::query()
                ->whereIn('state', [StoredFile::STATE_AVAILABLE, StoredFile::STATE_ARCHIVED])
                ->whereIn('confidentiality_level', $levelsUpTo)
                ->where(function ($w) use ($like) {
                    $w->where('original_name', 'like', $like)->orWhere('extracted_text', 'like', $like);
                });
            if (! empty($params['author_id'])) {
                $query->where('owner_id', (int) $params['author_id']);
            }
            foreach ($applyCommon($query)->get() as $file) {
                $item = $this->fallbackItem('file', $file->id, $file->original_name, (string) ($file->extracted_text ?? ''), $file, $q);
                $item['extraction_note'] = $file->extraction_status === StoredFile::EXTRACTION_NO_TEXT
                    ? StoredFile::NO_TEXT_MESSAGE_KEY
                    : null;
                $results[] = $item;
            }
        }

        if (in_array('document', $types, true) && empty($params['tag'])) {
            $query = Document::query()
                ->whereIn('status', [Document::STATUS_APPROVED, Document::STATUS_ARCHIVED])
                ->whereIn('confidentiality_level', $levelsUpTo)
                ->where(function ($w) use ($like) {
                    $w->where('title', 'like', $like)->orWhere('plain_text', 'like', $like);
                });
            if (! empty($params['author_id'])) {
                $query->where('author_id', (int) $params['author_id']);
            }
            foreach ($applyCommon($query)->get() as $document) {
                $results[] = $this->fallbackItem('document', $document->id, $document->title, (string) $document->plain_text, $document, $q);
            }
        }

        usort($results, fn ($a, $b) => strcmp((string) $b['updated_at'], (string) $a['updated_at']));
        $total = count($results);

        return [
            'data' => array_slice($results, ($page - 1) * $perPage, $perPage),
            'total' => $total,
            'page' => $page,
            'per_page' => $perPage,
            'degraded' => true,
        ];
    }

    /** @return array<string, mixed> */
    private function fallbackItem(string $type, int $id, string $title, string $body, Note|StoredFile|Document $model, string $q): array
    {
        return [
            'type' => $type,
            'id' => $id,
            'title' => $title,
            'snippet' => $this->excerpt($body, $q),
            'department_id' => (int) $model->department_id,
            'project_id' => $model->project_id !== null ? (int) $model->project_id : null,
            'author_id' => (int) ($type === 'document' ? $model->author_id : $model->owner_id),
            'confidentiality_level' => $model->confidentiality_level,
            'updated_at' => $model->updated_at?->toISOString(),
            'extraction_note' => null,
        ];
    }

    /** Plain excerpt around the first match (fallback snippets carry no <em>). */
    private function excerpt(string $body, string $q): string
    {
        $body = trim(preg_replace('/\s+/u', ' ', $body) ?? $body);
        if ($body === '') {
            return '';
        }

        $pos = mb_stripos($body, $q);
        if ($pos === false) {
            return mb_substr($body, 0, 200);
        }

        $start = max(0, $pos - 80);

        return ($start > 0 ? '…' : '').mb_substr($body, $start, 200).'…';
    }
}
