<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\WorkflowException;
use App\Http\Controllers\Controller;
use App\Http\Requests\RejectDocumentRequest;
use App\Http\Requests\UpdateDocumentRequest;
use App\Http\Resources\DocumentResource;
use App\Models\Document;
use App\Models\Note;
use App\Models\User;
use App\Services\AuthorizationService;
use App\Services\DocumentService;
use App\Services\ReviewService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Managed Documents (Module 6): lifecycle draft → in_review → approved
 * → archived, the reviewer pool, and promotion from notes. Every action
 * re-checks AuthorizationService::can() (the golden rule); the review
 * transitions themselves live in ReviewService, the rest in
 * DocumentService. Unauthorized documents are invisible (generic 404).
 */
class DocumentController extends Controller
{
    public function __construct(
        private AuthorizationService $authz,
        private DocumentService $documents,
        private ReviewService $reviews,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'documents.read')) {
            return $this->forbidden();
        }

        $query = Document::with(['author', 'department', 'claimer'])
            ->whereIn('department_id', $user->accessibleDepartmentIds());

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }
        if ($request->filled('department_id')) {
            $query->where('department_id', $request->integer('department_id'));
        }
        if ($request->filled('project_id')) {
            $query->where('project_id', $request->integer('project_id'));
        }
        if ($request->boolean('mine')) {
            $query->where('author_id', $user->id);
        }
        if ($request->filled('search')) {
            $query->where('title', 'like', '%'.$request->string('search').'%');
        }

        $documents = $query->orderByDesc('updated_at')->limit(200)->get()
            // Clearance is per document — filter after the scope.
            ->filter(fn (Document $doc) => $this->authz->can($user, 'documents.read', $doc))
            ->each(fn (Document $doc) => $doc->show_content = false)
            ->values();

        return response()->json(['data' => DocumentResource::collection($documents)]);
    }

    public function show(Request $request, Document $document): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'documents.read', $document)) {
            return $this->notFound();
        }

        return response()->json(['data' => new DocumentResource($this->detail($document))]);
    }

    /**
     * POST /notes/{note}/promote — the one button: "حوّل إلى وثيقة
     * رسمية وأرسل للمراجعة". Creates the document from the note's
     * current saved version AND submits it, atomically.
     */
    public function promote(Request $request, Note $note): JsonResponse
    {
        $user = $request->user();
        if ($note->isTrashed() || ! $this->authz->can($user, 'notes.read', $note)) {
            return $this->notFound();
        }
        if (! $this->authz->can($user, 'documents.create', [
            'department_id' => $note->department_id,
            'confidentiality_level' => $note->confidentiality_level,
            'status' => Document::STATUS_DRAFT,
        ])) {
            return $this->forbidden();
        }

        try {
            $document = $this->documents->promote($user, $note, $request);
        } catch (WorkflowException $e) {
            return response()->json($e->toPayload(), $e->status);
        }

        return response()->json(['data' => new DocumentResource($this->detail($document))], 201);
    }

    public function update(UpdateDocumentRequest $request, Document $document): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'documents.read', $document)) {
            return $this->notFound();
        }
        // can() enforces the draft state for documents.update; ownership
        // (author, or a manager helping) is checked on top.
        if (! $this->authz->can($user, 'documents.update', $document) || ! $this->isAuthorOrManager($user, $document)) {
            return $this->forbidden();
        }

        try {
            $document = $this->documents->updateDraft($user, $document, $request->validated(), $request);
        } catch (WorkflowException $e) {
            return response()->json($e->toPayload(), $e->status);
        }

        return response()->json(['data' => new DocumentResource($this->detail($document))]);
    }

    public function submit(Request $request, Document $document): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'documents.read', $document)) {
            return $this->notFound();
        }
        if (! $this->isAuthorOrManager($user, $document)) {
            return $this->forbidden();
        }

        try {
            $document = $this->reviews->submit($document, $user, $request);
        } catch (WorkflowException $e) {
            return response()->json($e->toPayload(), $e->status);
        }

        return response()->json(['data' => new DocumentResource($this->detail($document))]);
    }

    public function claim(Request $request, Document $document): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'documents.read', $document)) {
            return $this->notFound();
        }

        try {
            $document = $this->reviews->claim($document, $user, $request);
        } catch (WorkflowException $e) {
            return response()->json($e->toPayload(), $e->status);
        }

        return response()->json(['data' => new DocumentResource($this->detail($document))]);
    }

    public function approve(Request $request, Document $document): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'documents.read', $document)) {
            return $this->notFound();
        }

        try {
            $document = $this->reviews->approve($document, $user, $request);
        } catch (WorkflowException $e) {
            return response()->json($e->toPayload(), $e->status);
        }

        return response()->json(['data' => new DocumentResource($this->detail($document))]);
    }

    public function reject(RejectDocumentRequest $request, Document $document): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'documents.read', $document)) {
            return $this->notFound();
        }

        try {
            $document = $this->reviews->reject($document, $user, $request->validated()['reason'], $request);
        } catch (WorkflowException $e) {
            return response()->json($e->toPayload(), $e->status);
        }

        return response()->json(['data' => new DocumentResource($this->detail($document))]);
    }

    public function returnToQueue(Request $request, Document $document): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'documents.read', $document)) {
            return $this->notFound();
        }
        if (! $this->authz->can($user, 'documents.return_to_queue', $document)) {
            return $this->forbidden();
        }

        try {
            $document = $this->reviews->returnToQueue($document, $user, $request);
        } catch (WorkflowException $e) {
            return response()->json($e->toPayload(), $e->status);
        }

        return response()->json(['data' => new DocumentResource($this->detail($document))]);
    }

    public function newVersion(Request $request, Document $document): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'documents.read', $document)) {
            return $this->notFound();
        }
        if (! $this->isAuthorOrManager($user, $document)) {
            return $this->forbidden();
        }

        try {
            $successor = $this->documents->createNewVersion($user, $document, $request);
        } catch (WorkflowException $e) {
            return response()->json($e->toPayload(), $e->status);
        }

        return response()->json(['data' => new DocumentResource($this->detail($successor))], 201);
    }

    public function archive(Request $request, Document $document): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'documents.read', $document)) {
            return $this->notFound();
        }
        if (! $this->authz->can($user, 'documents.archive', $document)) {
            return $this->forbidden();
        }

        try {
            $document = $this->documents->archive($user, $document, $request);
        } catch (WorkflowException $e) {
            return response()->json($e->toPayload(), $e->status);
        }

        return response()->json(['data' => new DocumentResource($this->detail($document))]);
    }

    /** GET /review-queue — the shared department queue for this user. */
    public function reviewQueue(Request $request): JsonResponse
    {
        $documents = $this->reviews->queueFor($request->user())
            ->each(fn (Document $doc) => $doc->show_content = false);

        return response()->json(['data' => DocumentResource::collection($documents)]);
    }

    private function detail(Document $document): Document
    {
        $document->load(['author', 'department', 'claimer', 'decider']);
        $document->successor_id_value = $document->successor()->value('id');

        return $document;
    }

    private function isAuthorOrManager(User $user, Document $document): bool
    {
        return (int) $document->author_id === (int) $user->id
            || in_array($user->role, [User::ROLE_ADMIN, User::ROLE_KNOWLEDGE_MANAGER], true);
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
        // Generic on purpose: an unauthorized document must look
        // identical to a document that does not exist.
        return response()->json([
            'code' => 'not_found',
            'message' => 'Not available.',
        ], 404);
    }
}
