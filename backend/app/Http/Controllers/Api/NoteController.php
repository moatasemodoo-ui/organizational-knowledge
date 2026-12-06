<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\FromTemplateRequest;
use App\Http\Requests\SaveDraftRequest;
use App\Http\Requests\SaveVersionRequest;
use App\Http\Requests\StoreNoteRequest;
use App\Http\Requests\UpdateNoteRequest;
use App\Http\Resources\NoteResource;
use App\Http\Resources\NoteVersionResource;
use App\Models\Note;
use App\Models\NoteAlias;
use App\Models\NoteVersion;
use App\Models\StoredFile;
use App\Models\Template;
use App\Services\AuditService;
use App\Services\AuthorizationService;
use App\Services\DocumentContentService;
use App\Services\NoteService;
use App\Services\PdfExportService;
use App\Services\TemplateService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/**
 * Notes (Module 2). Every action re-checks AuthorizationService::can()
 * (the golden rule). Unauthorized notes are invisible: reads answer a
 * generic 404 so nothing about them leaks (no title, no count).
 */
class NoteController extends Controller
{
    public function __construct(
        private AuthorizationService $authz,
        private AuditService $audit,
        private NoteService $notes,
        private TemplateService $templates,
        private DocumentContentService $content,
        private PdfExportService $pdf,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'notes.read')) {
            return $this->forbidden();
        }

        $query = Note::with(['department', 'owner', 'tags'])
            ->withCount('versions')
            ->whereIn('department_id', $user->accessibleDepartmentIds());

        if ($request->boolean('trashed')) {
            // The trash shows only your own notes.
            $query->whereNotNull('trashed_at')->where('owner_id', $user->id);
        } else {
            $query->whereNull('trashed_at');
        }

        if ($request->filled('department_id')) {
            $query->where('department_id', $request->integer('department_id'));
        }
        if ($request->filled('project_id')) {
            $query->where('project_id', $request->integer('project_id'));
        }
        if ($request->boolean('mine')) {
            $query->where('owner_id', $user->id);
        }
        if ($request->filled('tag')) {
            $query->whereHas('tags', fn ($q) => $q->where('name', $request->string('tag')));
        }
        if ($request->filled('search')) {
            $term = '%'.$request->string('search').'%';
            $query->where(fn ($q) => $q->where('title', 'like', $term)
                ->orWhereHas('aliases', fn ($a) => $a->where('title', 'like', $term)));
        }

        $notes = $query->orderByDesc('updated_at')->limit(200)->get()
            // Clearance is per note — filter after the department scope.
            ->filter(fn (Note $note) => $this->authz->can($user, 'notes.read', $note))
            ->each(fn (Note $note) => $note->show_content = false)
            ->values();

        return response()->json(['data' => NoteResource::collection($notes)]);
    }

    public function store(StoreNoteRequest $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validated();

        if ($this->notes->titleTaken($data['department_id'], $data['title'])) {
            return response()->json($this->notes->titleConflictError($data['department_id'], $data['title'], $user), 409);
        }

        if (! $this->authz->can($user, 'notes.create', [
            'department_id' => $data['department_id'],
            'confidentiality_level' => $data['confidentiality_level'] ?? 'internal',
        ])) {
            return $this->forbidden();
        }

        $note = $this->notes->create($user, $data);
        $this->notes->saveVersion($user, $note, $note->content, 'الإصدار الأول');

        $this->audit->record($user, 'note.created', 'note', $note->id, [
            'title' => $note->title,
            'department_id' => $note->department_id,
        ], $request);

        return response()->json(['data' => new NoteResource($note->load(['department', 'owner', 'tags', 'aliases']))], 201);
    }

    public function show(Request $request, Note $note): JsonResponse
    {
        $user = $request->user();
        if ($note->isTrashed() || ! $this->authz->can($user, 'notes.read', $note)) {
            return $this->notFound();
        }

        $note->load(['department', 'owner', 'tags', 'aliases'])->loadCount('versions');
        $note->content = $this->notes->resolveNoteLinksForReader($user, $note->content ?? []);
        $draft = $note->drafts()->where('user_id', $user->id)->first();
        $note->draft_payload = $draft ? [
            'content' => $this->notes->resolveNoteLinksForReader($user, $draft->content ?? []),
            'updated_at' => $draft->updated_at?->toISOString(),
        ] : null;
        $note->backlinks_payload = $this->notes->authorizedBacklinks($user, $note);

        return response()->json(['data' => new NoteResource($note)]);
    }

    public function backlinks(Request $request, Note $note): JsonResponse
    {
        $user = $request->user();
        if ($note->isTrashed() || ! $this->authz->can($user, 'notes.read', $note)) {
            return $this->notFound();
        }

        return response()->json([
            'data' => $this->notes->authorizedBacklinks($user, $note),
        ]);
    }

    public function update(UpdateNoteRequest $request, Note $note): JsonResponse
    {
        $user = $request->user();
        if ($note->isTrashed() || ! $this->authz->can($user, 'notes.update', $note)) {
            return $this->notFound();
        }

        $data = $request->validated();
        $previousTitle = $note->title;
        if (array_key_exists('title', $data) && trim((string) $data['title']) === '') {
            return response()->json([
                'code' => 'invalid_title',
                'message' => 'Title must contain 1 through 255 characters with at least one non-whitespace character.',
            ], 422);
        }

        if (isset($data['title']) && trim($data['title']) !== $note->title
            && $this->notes->titleTaken($note->department_id, $data['title'], $note->id)) {
            return response()->json($this->notes->titleConflictError($note->department_id, $data['title'], $user, $note->id), 409);
        }

        $note = $this->notes->update($user, $note, $data);

        if ($previousTitle !== $note->title) {
            $this->audit->record($user, 'note.renamed', 'note', $note->id, [
                'previous_title' => $previousTitle,
                'new_title' => $note->title,
                'alias_created' => $previousTitle,
            ], $request);
        }

        $this->audit->record($user, 'note.updated', 'note', $note->id, [
            'title' => $note->title,
        ], $request);

        $note->load(['department', 'owner', 'tags', 'aliases'])->loadCount('versions');
        $note->backlinks_payload = $this->notes->authorizedBacklinks($user, $note);

        return response()->json(['data' => new NoteResource($note)]);
    }

    public function rename(Request $request, Note $note): JsonResponse
    {
        $user = $request->user();
        if ($note->isTrashed() || ! $this->authz->can($user, 'notes.update', $note)) {
            return $this->notFound();
        }

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
        ]);
        $newTitle = trim($validated['title']);
        if ($newTitle === '') {
            return response()->json([
                'code' => 'invalid_title',
                'message' => 'Title must contain 1 through 255 characters with at least one non-whitespace character.',
            ], 422);
        }

        if ($newTitle === $note->title) {
            return response()->json([
                'code' => 'title_unchanged',
                'message' => 'Enter a new title that differs from the current title.',
            ], 422);
        }

        if ($this->notes->titleTaken($note->department_id, $newTitle, $note->id)) {
            return response()->json($this->notes->titleConflictError($note->department_id, $newTitle, $user, $note->id), 409);
        }

        $result = $this->notes->rename($note, $newTitle);
        $updated = $result['note']->load(['department', 'owner', 'tags', 'aliases'])->loadCount('versions');
        $updated->backlinks_payload = $this->notes->authorizedBacklinks($user, $updated);

        $this->audit->record($user, 'note.renamed', 'note', $updated->id, [
            'previous_title' => $result['previous_title'],
            'new_title' => $updated->title,
            'alias_created' => $result['alias_created'],
        ], $request);

        return response()->json(['data' => new NoteResource($updated)]);
    }

    public function retireAlias(Request $request, Note $note, NoteAlias $alias): JsonResponse
    {
        $user = $request->user();
        if ($note->isTrashed() || (int) $alias->note_id !== (int) $note->id
            || ! $this->authz->can($user, 'notes.update', $note)) {
            return $this->notFound();
        }

        $retiredTitle = $this->notes->retireAlias($note, $alias);
        $this->audit->record($user, 'note.alias_retired', 'note', $note->id, [
            'alias_title' => $retiredTitle,
            'note_title' => $note->title,
        ], $request);

        $fresh = $note->fresh()->load(['department', 'owner', 'tags', 'aliases'])->loadCount('versions');
        $fresh->backlinks_payload = $this->notes->authorizedBacklinks($user, $fresh);

        return response()->json(['data' => new NoteResource($fresh)]);
    }

    public function destroy(Request $request, Note $note): JsonResponse
    {
        $user = $request->user();
        if ($note->isTrashed() || ! $this->authz->can($user, 'notes.delete', $note)) {
            return $this->notFound();
        }

        $note->update(['trashed_at' => now()]);
        $this->audit->record($user, 'note.trashed', 'note', $note->id, ['title' => $note->title], $request);
        \App\Jobs\SyncSearchIndexJob::dispatch('note', $note->id); // leaves the search index

        return response()->json(['data' => ['id' => $note->id, 'trashed_at' => $note->trashed_at?->toISOString()]]);
    }

    public function restore(Request $request, Note $note): JsonResponse
    {
        $user = $request->user();
        if (! $note->isTrashed() || (int) $note->owner_id !== (int) $user->id
            && ! $this->authz->can($user, 'notes.delete', $note)) {
            return $this->notFound();
        }

        $note->update(['trashed_at' => null]);
        $this->audit->record($user, 'note.restored', 'note', $note->id, ['title' => $note->title], $request);
        \App\Jobs\SyncSearchIndexJob::dispatch('note', $note->id); // back into the search index

        return response()->json(['data' => new NoteResource($note->load(['department', 'owner', 'tags']))]);
    }

    // -- drafts (smart autosave) ---------------------------------------

    public function showDraft(Request $request, Note $note): JsonResponse
    {
        $user = $request->user();
        if ($note->isTrashed() || ! $this->authz->can($user, 'notes.update', $note)) {
            return $this->notFound();
        }

        $draft = $note->drafts()->where('user_id', $user->id)->first();

        return response()->json(['data' => $draft ? [
            'content' => $this->notes->resolveNoteLinksForReader($user, $draft->content ?? []),
            'updated_at' => $draft->updated_at?->toISOString(),
        ] : null]);
    }

    public function saveDraft(SaveDraftRequest $request, Note $note): JsonResponse
    {
        $user = $request->user();
        if ($note->isTrashed() || ! $this->authz->can($user, 'notes.update', $note)) {
            return $this->notFound();
        }

        // No audit, no version, no indexing: a draft is a working copy.
        $this->notes->saveDraft($user, $note, $request->validated()['content']);

        return response()->json(['data' => ['saved' => true]]);
    }

    // -- versions ---------------------------------------------------------

    public function saveVersion(SaveVersionRequest $request, Note $note): JsonResponse
    {
        $user = $request->user();
        if ($note->isTrashed() || ! $this->authz->can($user, 'notes.update', $note)) {
            return $this->notFound();
        }

        $data = $request->validated();
        $version = $this->notes->saveVersion($user, $note, $data['content'] ?? null, $data['change_note'] ?? null);

        $this->audit->record($user, 'note.version_saved', 'note', $note->id, [
            'version_number' => $version->version_number,
        ], $request);

        return response()->json(['data' => new NoteVersionResource($version->load('creator'))], 201);
    }

    public function versions(Request $request, Note $note): JsonResponse
    {
        $user = $request->user();
        if ($note->isTrashed() || ! $this->authz->can($user, 'notes.read', $note)) {
            return $this->notFound();
        }

        $versions = $note->versions()->with('creator')->orderByDesc('version_number')->get()
            ->each(function (NoteVersion $v) use ($user) {
                if (is_array($v->content)) {
                    $v->content = $this->notes->resolveNoteLinksForReader($user, $v->content);
                }
            });

        return response()->json(['data' => NoteVersionResource::collection($versions)]);
    }

    public function compare(Request $request, Note $note): JsonResponse
    {
        $user = $request->user();
        if ($note->isTrashed() || ! $this->authz->can($user, 'notes.read', $note)) {
            return $this->notFound();
        }

        $from = $note->versions()->find($request->integer('from'));
        $to = $note->versions()->find($request->integer('to'));
        if ($from === null || $to === null) {
            return $this->notFound();
        }

        foreach ([$from, $to] as $ver) {
            if (is_array($ver->content)) {
                $ver->content = $this->notes->resolveNoteLinksForReader($user, $ver->content);
            }
        }

        return response()->json(['data' => [
            'from' => new NoteVersionResource($from->load('creator')),
            'to' => new NoteVersionResource($to->load('creator')),
        ]]);
    }

    public function restoreVersion(Request $request, Note $note, NoteVersion $version): JsonResponse
    {
        $user = $request->user();
        if ($note->isTrashed() || (int) $version->note_id !== (int) $note->id
            || ! $this->authz->can($user, 'notes.update', $note)) {
            return $this->notFound();
        }

        $newVersion = $this->notes->restoreVersion($user, $note, $version);

        $this->audit->record($user, 'note.version_restored', 'note', $note->id, [
            'restored_from' => $version->version_number,
            'version_number' => $newVersion->version_number,
        ], $request);

        return response()->json(['data' => new NoteVersionResource($newVersion->load('creator'))], 201);
    }

    // -- templates → notes -------------------------------------------------

    public function fromTemplate(FromTemplateRequest $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validated();

        $template = Template::find($data['template_id']);
        if ($template === null || $template->isRetired()) {
            return response()->json([
                'code' => 'template_unavailable',
                'message' => 'This template is not available.',
            ], 422);
        }

        if ($this->notes->titleTaken($data['department_id'], $data['title'])) {
            return response()->json($this->notes->titleConflictError($data['department_id'], $data['title'], $user), 409);
        }

        if (! $this->authz->can($user, 'notes.create', [
            'department_id' => $data['department_id'],
            'confidentiality_level' => $data['confidentiality_level'] ?? 'internal',
        ])) {
            return $this->forbidden();
        }

        $built = $this->templates->instantiate($user, $template, $data['fields'] ?? [], $data);

        $note = $this->notes->create($user, [
            'title' => $built['title'],
            'department_id' => $data['department_id'],
            'project_id' => $data['project_id'] ?? null,
            'confidentiality_level' => $data['confidentiality_level'] ?? 'internal',
            'content' => $built['content'],
            'tags' => $data['tags'] ?? [],
        ]);
        $this->notes->saveVersion($user, $note, $note->content, 'الإصدار الأول');

        $this->audit->record($user, 'note.created_from_template', 'note', $note->id, [
            'title' => $note->title,
            'template_id' => $template->id,
        ], $request);

        return response()->json(['data' => new NoteResource($note->load(['department', 'owner', 'tags', 'aliases']))], 201);
    }

    // -- export --------------------------------------------------------------

    public function export(Request $request, Note $note): \Symfony\Component\HttpFoundation\Response
    {
        $user = $request->user();
        if ($note->isTrashed() || ! $this->authz->can($user, 'notes.read', $note)) {
            return response()->json(['code' => 'not_found', 'message' => 'Not available.'], 404);
        }

        // A link or embedded file image is shown only when the exporter may read it;
        // otherwise it renders as the generic "not available".
        $resolver = function (int $targetId, string $title) use ($user): ?string {
            $target = Note::find($targetId);
            if ($target === null || $target->isTrashed()) {
                return null;
            }

            return $this->authz->can($user, 'notes.read', $target) ? $target->title : null;
        };

        $fileImageResolver = function (int $fileId, string $alt) use ($user): ?array {
            $file = StoredFile::find($fileId);
            if ($file === null
                || ! in_array($file->state, [StoredFile::STATE_AVAILABLE, StoredFile::STATE_ARCHIVED], true)
                || $file->preview_class !== StoredFile::PREVIEW_CLASS_PREVIEW
                || ! str_starts_with((string) $file->mime_type, 'image/')
                || ! $this->authz->can($user, 'files.read', $file)) {
                return null;
            }
            $bytes = Storage::disk($file->disk)->get($file->storagePath());
            if ($bytes === null || $bytes === '') {
                return null;
            }

            return [
                'alt' => $alt !== '' ? $alt : $file->original_name,
                'src' => 'data:'.$file->mime_type.';base64,'.base64_encode($bytes),
            ];
        };

        $format = $request->string('format', 'html')->toString();

        if ($format === 'pdf') {
            // mPDF + the Almarai font shape Arabic correctly (connected
            // letters, RTL). A missing font is a server configuration
            // problem: the service logs it and we refuse with a clear
            // error instead of printing disconnected letters.
            try {
                $bytes = $this->pdf->render($note->title, $this->content->toHtml($note->content, $resolver, $fileImageResolver));
            } catch (\RuntimeException) {
                return response()->json([
                    'code' => 'pdf_unavailable',
                    'message' => 'PDF export is temporarily unavailable.',
                ], 500);
            }

            return response($bytes, 200, [
                'Content-Type' => 'application/pdf',
                'Content-Disposition' => 'attachment; filename="note-'.$note->id.'.pdf"',
            ]);
        }

        if ($format === 'md') {
            $markdown = "# {$note->title}\n\n".$this->content->toMarkdown($note->content, $resolver, $fileImageResolver);

            return response($markdown, 200, [
                'Content-Type' => 'text/markdown; charset=UTF-8',
                'Content-Disposition' => 'attachment; filename="note-'.$note->id.'.md"',
            ]);
        }

        $bodyHtml = $this->content->toHtml($note->content, $resolver, $fileImageResolver);
        $safeTitle = e($note->title);
        $standaloneHtml = <<<HTML
<!DOCTYPE html>
<html dir="auto" lang="ar">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{$safeTitle}</title>
<style>
  body { font-family: system-ui, -apple-system, "Segoe UI", Tahoma, Arial, sans-serif; max-width: 800px; margin: 2.5rem auto; padding: 0 1.25rem; line-height: 1.7; color: #1f2937; }
  h1, h2, h3 { color: #111827; margin-top: 1.5em; }
  blockquote { border-inline-start: 4px solid #6366f1; margin: 1rem 0; padding: 0.25rem 1rem; color: #4b5563; background: #f9fafb; }
  pre, code { background: #f3f4f6; border-radius: 6px; padding: 0.15rem 0.35rem; font-size: 0.9em; }
  pre { padding: 1rem; overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
  th, td { border: 1px solid #d1d5db; padding: 0.5rem 0.75rem; text-align: start; }
  th { background: #f9fafb; }
</style>
</head>
<body>
<h1>{$safeTitle}</h1>
{$bodyHtml}
</body>
</html>
HTML;

        return response($standaloneHtml, 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="note-'.$note->id.'.html"',
        ]);
    }

    private function forbidden(): JsonResponse
    {
        return response()->json([
            'code' => 'forbidden',
            'message' => 'You are not allowed to do this.',
        ], 403);
    }

    private function notFound(): JsonResponse
    {
        // Generic on purpose: an unauthorized note must look identical
        // to a note that does not exist.
        return response()->json([
            'code' => 'not_found',
            'message' => 'Not available.',
        ], 404);
    }
}
