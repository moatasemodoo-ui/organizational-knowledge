<?php

namespace App\Services;

use App\Models\Document;
use App\Models\Note;
use App\Models\NoteLink;
use App\Models\StoredFile;
use App\Models\User;

/**
 * The knowledge graph (Phase 4, Module 8 — KG-01..KG-04).
 *
 * NOT a second database: the graph is built on demand from what the
 * system already knows — note [[links]], a document's source note,
 * shared projects and shared tags — by breadth-first walking from a
 * focus item.
 *
 * THE RULE: every node, the focus included, must pass the central
 * can() read check for THIS user. An unauthorized neighbour is dropped
 * together with its edges — its title never appears. The response is
 * hard-capped (config search.graph_max_nodes = 100); when the cap
 * stops the walk, `truncated` says so.
 */
class GraphService
{
    /**
     * Per-expansion candidate limit, so one hub item cannot flood the
     * walk. Deliberately ABOVE the node cap: the 100-node cap (with its
     * `truncated` flag) is the binding limit, this only bounds work.
     */
    private const EXPANSION_LIMIT = 200;

    public function __construct(private AuthorizationService $authz)
    {
    }

    /**
     * @return array{nodes: array<int, array{id: string, type: string, title: string}>, edges: array<int, array{source: string, target: string, kind: string}>, truncated: bool}|null
     *         null when the focus does not exist or the user may not see it (the controller answers a generic 404)
     */
    public function graph(User $user, string $focusType, int $focusId, int $depth): ?array
    {
        $focus = $this->resolve($focusType, $focusId);
        if ($focus === null || ! $this->readable($user, $focusType, $focus)) {
            return null;
        }

        $maxNodes = (int) config('search.graph_max_nodes', 100);
        $depth = max(1, min(2, $depth));

        /** @var array<string, array{id: string, type: string, title: string}> $nodes */
        $nodes = [];
        /** @var array<string, array{source: string, target: string, kind: string}> $edges */
        $edges = [];
        $truncated = false;

        $focusKey = $focusType.':'.$focusId;
        $nodes[$focusKey] = $this->node($focusType, $focus);
        $frontier = [[$focusType, $focus]];

        for ($level = 0; $level < $depth && $frontier !== []; $level++) {
            $next = [];
            foreach ($frontier as [$type, $model]) {
                $sourceKey = $type.':'.$model->id;
                foreach ($this->neighbours($type, $model) as [$nType, $nModel, $kind]) {
                    $nKey = $nType.':'.$nModel->id;

                    if (! isset($nodes[$nKey])) {
                        if (count($nodes) >= $maxNodes) {
                            $truncated = true;
                            continue;
                        }
                        if (! $this->readable($user, $nType, $nModel)) {
                            continue; // dropped WITH its edges — no trace
                        }
                        $nodes[$nKey] = $this->node($nType, $nModel);
                        $next[] = [$nType, $nModel];
                    }

                    if (isset($nodes[$nKey])) {
                        $edgeKey = $this->edgeKey($sourceKey, $nKey, $kind);
                        $edges[$edgeKey] = ['source' => $sourceKey, 'target' => $nKey, 'kind' => $kind];
                    }
                }
            }
            $frontier = $next;
        }

        return [
            'nodes' => array_values($nodes),
            'edges' => array_values($edges),
            'truncated' => $truncated,
        ];
    }

    // -----------------------------------------------------------------

    private function resolve(string $type, int $id): Note|StoredFile|Document|null
    {
        return match ($type) {
            'note' => Note::find($id),
            'file' => StoredFile::find($id),
            'document' => Document::find($id),
            default => null,
        };
    }

    /** The central read check per type + no trashed/purged items in the graph. */
    private function readable(User $user, string $type, Note|StoredFile|Document $model): bool
    {
        $action = match ($type) {
            'note' => 'notes.read',
            'file' => 'files.read',
            'document' => 'documents.read',
        };

        if ($model instanceof Note && $model->isTrashed()) {
            return false;
        }
        if ($model instanceof StoredFile
            && in_array($model->state, [StoredFile::STATE_TRASHED, StoredFile::STATE_PURGED], true)) {
            return false;
        }

        return $this->authz->can($user, $action, $model);
    }

    /** @return array{id: string, type: string, title: string} */
    private function node(string $type, Note|StoredFile|Document $model): array
    {
        return [
            'id' => $type.':'.$model->id,
            'type' => $type,
            'title' => $type === 'file' ? $model->original_name : $model->title,
        ];
    }

    private function edgeKey(string $a, string $b, string $kind): string
    {
        // Undirected for de-duplication: A—B and B—A are the same edge.
        $pair = [$a, $b];
        sort($pair);

        return $pair[0].'|'.$pair[1].'|'.$kind;
    }

    /**
     * Candidate neighbours of one node (BEFORE authorization — every
     * candidate is can()-checked by the caller before it may appear).
     *
     * @return array<int, array{0: string, 1: Note|StoredFile|Document, 2: string}>
     */
    private function neighbours(string $type, Note|StoredFile|Document $model): array
    {
        $out = [];

        if ($model instanceof Note) {
            // [[links]] in both directions.
            $linkedIds = NoteLink::where('note_id', $model->id)->pluck('target_note_id')
                ->merge(NoteLink::where('target_note_id', $model->id)->pluck('note_id'))
                ->unique()->take(self::EXPANSION_LIMIT);
            foreach (Note::whereIn('id', $linkedIds)->get() as $note) {
                $out[] = ['note', $note, 'link'];
            }

            // Documents promoted from this note.
            foreach (Document::where('note_id', $model->id)->limit(self::EXPANSION_LIMIT)->get() as $document) {
                $out[] = ['document', $document, 'document_of'];
            }

            // Notes sharing a tag.
            $tagIds = $model->tags()->pluck('tags.id');
            if ($tagIds->isNotEmpty()) {
                $tagged = Note::where('id', '!=', $model->id)
                    ->whereNull('trashed_at')
                    ->whereHas('tags', fn ($q) => $q->whereIn('tags.id', $tagIds))
                    ->limit(self::EXPANSION_LIMIT)->get();
                foreach ($tagged as $note) {
                    $out[] = ['note', $note, 'tag'];
                }
            }
        }

        if ($model instanceof Document && $model->note_id !== null) {
            $note = Note::find($model->note_id);
            if ($note !== null) {
                $out[] = ['note', $note, 'document_of'];
            }
        }

        // Shared project: notes + files + documents in the same project.
        $projectId = $model->project_id ?? null;
        if ($projectId !== null) {
            foreach (Note::where('project_id', $projectId)->whereNull('trashed_at')->limit(self::EXPANSION_LIMIT)->get() as $note) {
                if (! ($model instanceof Note && $note->id === $model->id)) {
                    $out[] = ['note', $note, 'project'];
                }
            }
            foreach (StoredFile::where('project_id', $projectId)
                ->whereNotIn('state', [StoredFile::STATE_TRASHED, StoredFile::STATE_PURGED])
                ->limit(self::EXPANSION_LIMIT)->get() as $file) {
                if (! ($model instanceof StoredFile && $file->id === $model->id)) {
                    $out[] = ['file', $file, 'project'];
                }
            }
            foreach (Document::where('project_id', $projectId)->limit(self::EXPANSION_LIMIT)->get() as $document) {
                if (! ($model instanceof Document && $document->id === $model->id)) {
                    $out[] = ['document', $document, 'project'];
                }
            }
        }

        return $out;
    }
}
