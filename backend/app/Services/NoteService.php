<?php

namespace App\Services;

use App\Models\Note;
use App\Models\NoteVersion;
use App\Models\Tag;
use App\Models\User;
use Illuminate\Validation\ValidationException;

/**
 * Business rules for notes (Module 2): title uniqueness per department
 * (including aliases), rename → alias, draft upserts, version snapshots.
 * Authorization is NOT done here — controllers call
 * AuthorizationService::can() first (the golden rule).
 */
class NoteService
{
    public function __construct(private DocumentContentService $content)
    {
    }

    /** Is this title free in the department (titles + aliases, any case)? */
    public function titleTaken(int $departmentId, string $title, ?int $ignoreNoteId = null): bool
    {
        $needle = mb_strtolower(trim($title));

        $titleHit = Note::where('department_id', $departmentId)
            ->when($ignoreNoteId, fn ($q) => $q->where('id', '!=', $ignoreNoteId))
            ->get(['id', 'title'])
            ->contains(fn (Note $n) => mb_strtolower($n->title) === $needle);

        if ($titleHit) {
            return true;
        }

        return Note::where('department_id', $departmentId)
            ->when($ignoreNoteId, fn ($q) => $q->where('id', '!=', $ignoreNoteId))
            ->whereHas('aliases', fn ($q) => $q->whereRaw('LOWER(title) = ?', [$needle]))
            ->exists();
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

    /** @throws ValidationException with a suggested alternative title. */
    public function assertTitleAvailable(int $departmentId, string $title, ?int $ignoreNoteId = null): void
    {
        if ($this->titleTaken($departmentId, $title, $ignoreNoteId)) {
            throw ValidationException::withMessages([
                'title' => ['هذا العنوان مستخدم في هذا القسم.'],
            ])->errorBag('default');
        }
    }

    public function titleConflictError(int $departmentId, string $title): array
    {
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

    public function update(User $user, Note $note, array $data): Note
    {
        if (isset($data['title']) && trim($data['title']) !== $note->title) {
            $newTitle = trim($data['title']);
            $this->assertTitleAvailable($note->department_id, $newTitle, $note->id);
            // The old title becomes an alias, so existing [[links]] and
            // anyone searching the old title still find this note.
            $note->aliases()->firstOrCreate(['title' => $note->title]);
            $note->title = $newTitle;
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

        // Phase 4: title / tags / level / project changes affect the
        // search index entry (the job re-checks eligibility).
        \App\Jobs\SyncSearchIndexJob::dispatch('note', $note->id);

        return $note;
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
