<?php

namespace App\Services;

use App\Models\Note;
use App\Models\NoteAlias;
use App\Models\NoteLink;
use App\Models\NoteVersion;
use App\Models\StoredFile;
use App\Models\Tag;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Business rules for notes (Module 2): title uniqueness per department
 * (including aliases), rename → alias, draft upserts, version snapshots.
 * Authorization is NOT done here — controllers call
 * AuthorizationService::can() first (the golden rule).
 */
class NoteService
{
    public function __construct(
        private DocumentContentService $content,
        private ?AuthorizationService $authz = null,
    ) {
    }

    private function authz(): AuthorizationService
    {
        return $this->authz ??= app(AuthorizationService::class);
    }

    /** Is this title free in the department (active titles + active note aliases, any case)? */
    public function titleTaken(int $departmentId, string $title, ?int $ignoreNoteId = null): bool
    {
        return $this->findTitleConflict($departmentId, $title, $ignoreNoteId) !== null;
    }

    /** Locate the conflicting Active Note (by title or alias) in the department, if any. */
    public function findTitleConflict(int $departmentId, string $title, ?int $ignoreNoteId = null): ?Note
    {
        $needle = mb_strtolower(trim($title));

        $titleMatch = Note::where('department_id', $departmentId)
            ->whereNull('trashed_at')
            ->when($ignoreNoteId, fn ($q) => $q->where('id', '!=', $ignoreNoteId))
            ->get()
            ->first(fn (Note $n) => mb_strtolower(trim($n->title)) === $needle);

        if ($titleMatch !== null) {
            return $titleMatch;
        }

        $aliasMatches = NoteAlias::with('note')
            ->whereHas('note', fn ($q) => $q
                ->where('department_id', $departmentId)
                ->whereNull('trashed_at')
                ->when($ignoreNoteId, fn ($nq) => $nq->where('id', '!=', $ignoreNoteId)))
            ->get()
            ->first(fn (NoteAlias $a) => mb_strtolower(trim($a->title)) === $needle);

        return $aliasMatches?->note;
    }

    /** First free alternative: "Title (2)", "Title (3)", … */
    public function suggestTitle(int $departmentId, string $title): string
    {
        $base = trim($title);
        $i = 2;
        do {
            $candidate = "{$base} ({$i})";
            $i++;
        } while ($this->titleTaken($departmentId, $candidate));

        return $candidate;
    }

    /** @throws ValidationException with a non-disclosing conflict message. */
    public function assertTitleAvailable(int $departmentId, string $title, ?int $ignoreNoteId = null): void
    {
        if ($this->titleTaken($departmentId, $title, $ignoreNoteId)) {
            throw ValidationException::withMessages([
                'title' => ['This title is unavailable.'],
            ])->errorBag('default');
        }
    }

    /**
     * Build conflict error payload. If the conflicting Note is inaccessible
     * to $user, report only generic unavailability without disclosing any detail (§4.5.4).
     */
    public function titleConflictError(int $departmentId, string $title, ?User $user = null, ?int $ignoreNoteId = null): array
    {
        if ($user !== null) {
            $conflict = $this->findTitleConflict($departmentId, $title, $ignoreNoteId);
            if ($conflict !== null && ! $this->authz()->can($user, 'notes.read', $conflict)) {
                return [
                    'code' => 'title_unavailable',
                    'message' => 'This title is unavailable.',
                ];
            }
        }

        return [
            'code' => 'title_taken',
            'message' => 'This title is already used in this department.',
            'suggested_title' => $this->suggestTitle($departmentId, $title),
        ];
    }

    public function create(User $user, array $data): Note
    {
        $this->assertTitleAvailable($data['department_id'], $data['title']);

        $content = $data['content'] ?? self::emptyDocument();

        $note = Note::create([
            'title' => trim($data['title']),
            'department_id' => $data['department_id'],
            'project_id' => $data['project_id'] ?? null,
            'owner_id' => $user->id,
            'confidentiality_level' => $data['confidentiality_level'] ?? User::CLEARANCE_INTERNAL,
            'content' => $content,
            'plain_text' => $this->content->toPlainText($content),
        ]);

        if (! empty($data['tags'])) {
            $this->syncTags($note, $data['tags']);
        }

        return $note;
    }

    /**
     * Atomically rename a note and record its prior title as a Note Alias (§4.5.9-12).
     * Identity, creator, owner, Owning Department, and identity-bound links remain intact.
     */
    public function rename(Note $note, string $rawTitle): array
    {
        $newTitle = trim($rawTitle);
        if ($newTitle === '' || mb_strlen($newTitle) > 255) {
            throw ValidationException::withMessages([
                'title' => ['Title must contain 1 through 255 characters with at least one non-whitespace character.'],
            ]);
        }

        $previousTitle = $note->title;
        $aliasCreated = null;

        DB::transaction(function () use ($note, $newTitle, $previousTitle, &$aliasCreated) {
            $this->assertTitleAvailable($note->department_id, $newTitle, $note->id);

            if (mb_strtolower($newTitle) !== mb_strtolower(trim($previousTitle))) {
                $existingSame = $note->aliases()
                    ->get()
                    ->filter(fn (NoteAlias $a) => mb_strtolower(trim($a->title)) === mb_strtolower($newTitle));
                foreach ($existingSame as $staleAlias) {
                    $staleAlias->delete();
                }

                $created = $note->aliases()->firstOrCreate(['title' => $previousTitle]);
                $aliasCreated = $created->title;
            }

            $note->title = $newTitle;
            $note->save();
        });

        \App\Jobs\SyncSearchIndexJob::dispatch('note', $note->id);

        return [
            'note' => $note->fresh(),
            'previous_title' => $previousTitle,
            'alias_created' => $aliasCreated,
        ];
    }

    /** Retire one Note Alias without altering Note identity or existing links (§4.5.13). */
    public function retireAlias(Note $note, NoteAlias $alias): string
    {
        $retiredTitle = $alias->title;

        DB::transaction(function () use ($alias) {
            $alias->delete();
        });

        \App\Jobs\SyncSearchIndexJob::dispatch('note', $note->id);

        return $retiredTitle;
    }

    /**
     * Authorized backlinks pointing to $targetNote (§4.4.6, §4.4.8).
     * Only active Notes currently readable by $user appear; counts reflect only authorized backlinks.
     *
     * @return list<array{id:int, title:string, department_id:int, department_name:string, preview:string, updated_at:?string}>
     */
    public function authorizedBacklinks(User $user, Note $targetNote): array
    {
        $sourceIds = NoteLink::where('target_note_id', $targetNote->id)
            ->pluck('note_id')
            ->unique()
            ->values();

        if ($sourceIds->isEmpty()) {
            return [];
        }

        return Note::with('department')
            ->whereIn('id', $sourceIds)
            ->whereNull('trashed_at')
            ->orderByDesc('updated_at')
            ->get()
            ->filter(fn (Note $source) => $this->authz()->can($user, 'notes.read', $source))
            ->map(function (Note $source) {
                $snippet = trim((string) preg_replace('/\s+/', ' ', (string) $source->plain_text));
                return [
                    'id' => $source->id,
                    'title' => $source->title,
                    'department_id' => $source->department_id,
                    'department_name' => $source->department?->name ?? '',
                    'preview' => mb_strimwidth($snippet, 0, 120, '…'),
                    'updated_at' => $source->updated_at?->toISOString(),
                ];
            })
            ->values()
            ->all();
    }

    /** Refresh authorized noteLink and fileImage nodes on read; flag inaccessible targets cleanly without leaking metadata. */
    public function resolveNoteLinksForReader(User $user, array $doc): array
    {
        $targetIds = $this->content->extractLinkTargetIds($doc);
        $fileIds = $this->content->extractFileImageIds($doc);
        if ($targetIds === [] && $fileIds === []) {
            return $doc;
        }

        $resolvedNotes = [];
        if ($targetIds !== []) {
            $targets = Note::whereIn('id', $targetIds)->whereNull('trashed_at')->get()->keyBy('id');
            foreach ($targetIds as $tid) {
                $t = $targets->get($tid);
                if ($t !== null && $this->authz()->can($user, 'notes.read', $t)) {
                    $resolvedNotes[$tid] = ['accessible' => true, 'title' => $t->title];
                } else {
                    $resolvedNotes[$tid] = ['accessible' => false, 'title' => null];
                }
            }
        }

        $resolvedFiles = [];
        if ($fileIds !== []) {
            $files = StoredFile::whereIn('id', $fileIds)->get()->keyBy('id');
            foreach ($fileIds as $fid) {
                $f = $files->get($fid);
                $allowed = $f !== null
                    && in_array($f->state, [StoredFile::STATE_AVAILABLE, StoredFile::STATE_ARCHIVED], true)
                    && $f->preview_class === StoredFile::PREVIEW_CLASS_PREVIEW
                    && str_starts_with((string) $f->mime_type, 'image/')
                    && $this->authz()->can($user, 'files.read', $f);
                $resolvedFiles[$fid] = $allowed;
            }
        }

        $walk = function (array $node) use (&$walk, $resolvedNotes, $resolvedFiles): array {
            if (($node['type'] ?? null) === 'noteLink' && isset($node['attrs']['noteId'])) {
                $tid = (int) $node['attrs']['noteId'];
                $info = $resolvedNotes[$tid] ?? ['accessible' => false, 'title' => null];
                $node['attrs']['accessible'] = $info['accessible'];
                if ($info['accessible'] && $info['title'] !== null) {
                    $node['attrs']['title'] = $info['title'];
                }
            } elseif (($node['type'] ?? null) === 'fileImage' && isset($node['attrs']['fileId'])) {
                $fid = (int) $node['attrs']['fileId'];
                $allowed = $resolvedFiles[$fid] ?? false;
                $node['attrs']['accessible'] = $allowed;
                if (! $allowed) {
                    $node['attrs']['alt'] = '';
                }
            }
            if (isset($node['content']) && is_array($node['content'])) {
                $node['content'] = array_map($walk, $node['content']);
            }
            return $node;
        };

        return $walk($doc);
    }

    public function update(User $user, Note $note, array $data): Note
    {
        return DB::transaction(function () use ($note, $data) {
            if (isset($data['title']) && trim($data['title']) !== $note->title) {
                $this->rename($note, $data['title']);
                $note->refresh();
            }

            foreach (['project_id', 'confidentiality_level'] as $field) {
                if (array_key_exists($field, $data)) {
                    $note->{$field} = $data[$field];
                }
            }

            if (isset($data['content']) && is_array($data['content'])) {
                $note->content = $data['content'];
                $note->plain_text = $this->content->toPlainText($data['content']);
            }

            $note->save();

            if (isset($data['tags'])) {
                $this->syncTags($note, $data['tags']);
            }

            \App\Jobs\SyncSearchIndexJob::dispatch('note', $note->id);

            return $note;
        });
    }

    /**
     * Smart autosave: ONE draft row per (note, user), upserted. Never a
     * version, never audited, never indexed.
     */
    public function saveDraft(User $user, Note $note, array $content): void
    {
        $note->drafts()->updateOrCreate(
            ['user_id' => $user->id],
            [
                'content' => $content,
                'plain_text' => $this->content->toPlainText($content),
            ],
        );
    }

    /**
     * Explicit "save version": snapshot the given content (or the user's
     * draft, or the current content) as the next version and make it the
     * note's current content. The draft is cleared — it is saved now.
     */
    public function saveVersion(User $user, Note $note, ?array $content = null, ?string $changeNote = null): NoteVersion
    {
        $draft = $note->drafts()->where('user_id', $user->id)->first();
        $content ??= $draft?->content ?? $note->content;

        $version = $note->versions()->create([
            'version_number' => (int) $note->versions()->max('version_number') + 1,
            'title' => $note->title,
            'content' => $content,
            'plain_text' => $this->content->toPlainText($content),
            'change_note' => $changeNote,
            'created_by' => $user->id,
        ]);

        $note->update([
            'content' => $content,
            'plain_text' => $version->plain_text,
        ]);

        $this->syncLinks($note, $content);
        $draft?->delete();

        // Phase 4: a saved version is what makes a note searchable
        // (drafts are never indexed).
        \App\Jobs\SyncSearchIndexJob::dispatch('note', $note->id);

        return $version;
    }

    /** Restore is non-destructive: it creates a NEW version. */
    public function restoreVersion(User $user, Note $note, NoteVersion $version): NoteVersion
    {
        return $this->saveVersion($user, $note, $version->content, 'استعادة الإصدار '.$version->version_number);
    }

    /** Keep note_links in step with the [[links]] inside the content. */
    public function syncLinks(Note $note, array $content): void
    {
        $targets = array_filter(
            $this->content->extractLinkTargetIds($content),
            fn (int $id) => $id !== $note->id,
        );

        $note->links()->delete();
        foreach ($targets as $targetId) {
            if (Note::whereKey($targetId)->exists()) {
                $note->links()->create(['target_note_id' => $targetId]);
            }
        }
    }

    /** Tags are labels only — sync by name, creating new labels as needed. */
    public function syncTags(Note $note, array $names): void
    {
        $ids = [];
        foreach ($names as $name) {
            $name = trim((string) $name);
            if ($name !== '') {
                $ids[] = Tag::firstOrCreate(['name' => $name])->id;
            }
        }
        $note->tags()->sync($ids);
    }

    public static function emptyDocument(): array
    {
        return [
            'type' => 'doc',
            'content' => [
                ['type' => 'paragraph', 'content' => []],
            ],
        ];
    }
}
