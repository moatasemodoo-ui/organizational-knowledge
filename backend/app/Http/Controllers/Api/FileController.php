<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\NameConflictException;
use App\Exceptions\UploadRejectedException;
use App\Http\Controllers\Controller;
use App\Http\Requests\ArchiveFolderRequest;
use App\Http\Requests\UploadFileRequest;
use App\Http\Resources\StoredFileResource;
use App\Models\StoredFile;
use App\Models\User;
use App\Services\AuditService;
use App\Services\AuthorizationService;
use App\Services\FileService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;

/**
 * Files (Module 3). Folders are a view/path only — permission always
 * comes from the file's department + confidentiality via can().
 * Unauthorized files answer a generic 404 (nothing leaks).
 * Downloads of confidential files are audited.
 */
class FileController extends Controller
{
    public function __construct(
        private AuthorizationService $authz,
        private AuditService $audit,
        private FileService $files,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'files.read')) {
            return $this->forbidden();
        }

        $query = StoredFile::with(['department', 'owner'])
            ->withCount('versions')
            ->whereIn('department_id', $user->accessibleDepartmentIds());

        $state = $request->string('state')->toString();
        if ($state === StoredFile::STATE_TRASHED) {
            // The trash shows only your own files.
            $query->where('state', StoredFile::STATE_TRASHED)->where('owner_id', $user->id);
        } elseif ($state !== '') {
            $query->where('state', $state);
        } else {
            $query->whereNotIn('state', [StoredFile::STATE_TRASHED, StoredFile::STATE_PURGED]);
        }

        if ($request->has('folder_path')) {
            $query->where('folder_path', $this->files->normalizeFolderPath($request->string('folder_path')->toString()));
        }
        if ($request->filled('department_id')) {
            $query->where('department_id', $request->integer('department_id'));
        }
        if ($request->filled('project_id')) {
            $query->where('project_id', $request->integer('project_id'));
        }
        if ($request->filled('category')) {
            $query->where('category', $request->string('category'));
        }
        if ($request->boolean('mine')) {
            $query->where('owner_id', $user->id);
        }

        $files = $query->orderBy('original_name')->limit(500)->get()
            ->filter(fn (StoredFile $file) => $this->authz->can($user, 'files.read', $file))
            ->values();

        return response()->json(['data' => StoredFileResource::collection($files)]);
    }

    public function store(UploadFileRequest $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validated();

        if (! $this->authz->can($user, 'files.create', [
            'department_id' => $data['department_id'],
            'confidentiality_level' => $data['confidentiality_level'] ?? 'internal',
        ])) {
            return $this->forbidden();
        }

        try {
            $file = $this->files->upload($user, $request->file('file'), $data);
        } catch (NameConflictException $e) {
            return response()->json([
                'code' => 'name_conflict',
                'message' => 'A file with this name already exists in this folder. Choose: replace it, keep both, or cancel.',
                'existing_file_id' => $e->existingFileId,
            ], 409);
        } catch (UploadRejectedException $e) {
            $this->audit->record($user, 'file.rejected', 'file', null, [
                'name' => $data['original_name'] ?? $request->file('file')->getClientOriginalName(),
                'reason' => $e->errorCode,
            ], $request);

            return response()->json([
                'code' => $e->errorCode,
                'message' => $e->getMessage(),
            ], 422);
        }

        $this->audit->record($user, 'file.uploaded', 'file', $file->id, [
            'name' => $file->original_name,
            'state' => $file->state,
        ], $request);

        return response()->json(['data' => new StoredFileResource($file->load(['department', 'owner']))], 201);
    }

    public function show(Request $request, StoredFile $file): JsonResponse
    {
        if (! $this->readable($request, $file)) {
            return $this->notFound();
        }

        return response()->json(['data' => new StoredFileResource($file->load(['department', 'owner'])->loadCount('versions'))]);
    }

    public function download(Request $request, StoredFile $file): SymfonyResponse
    {
        if (! $this->readable($request, $file)
            || ! in_array($file->state, [StoredFile::STATE_AVAILABLE, StoredFile::STATE_ARCHIVED], true)) {
            return $this->notFound();
        }

        // Downloads of confidential files are audited (Module 3 / AL).
        if ($file->confidentiality_level === User::CLEARANCE_CONFIDENTIAL) {
            $this->audit->record($request->user(), 'file.downloaded', 'file', $file->id, [
                'name' => $file->original_name,
            ], $request);
        }

        return Storage::disk($file->disk)->download($file->storagePath(), $file->original_name);
    }

    public function preview(Request $request, StoredFile $file): SymfonyResponse
    {
        if (! $this->readable($request, $file)
            || $file->preview_class !== StoredFile::PREVIEW_CLASS_PREVIEW
            || ! in_array($file->state, [StoredFile::STATE_AVAILABLE, StoredFile::STATE_ARCHIVED], true)) {
            return $this->notFound();
        }

        $contents = Storage::disk($file->disk)->get($file->storagePath());

        return response($contents, 200, [
            'Content-Type' => $file->mime_type ?? 'application/octet-stream',
            'Content-Disposition' => 'inline; filename="'.addslashes($file->original_name).'"',
        ]);
    }

    public function versions(Request $request, StoredFile $file): JsonResponse
    {
        if (! $this->readable($request, $file)) {
            return $this->notFound();
        }

        $versions = $file->versions()->orderByDesc('version_number')->get()
            ->map(fn ($v) => [
                'id' => $v->id,
                'version_number' => $v->version_number,
                'size' => $v->size,
                'mime_type' => $v->mime_type,
                'created_by' => $v->created_by,
                'created_at' => $v->created_at?->toISOString(),
            ]);

        return response()->json(['data' => $versions]);
    }

    public function trash(Request $request, StoredFile $file): JsonResponse
    {
        if (! $this->destructiveAllowed($request, $file) || $file->state === StoredFile::STATE_TRASHED) {
            return $this->notFound();
        }

        $file = $this->files->trash($file);
        $this->audit->record($request->user(), 'file.trashed', 'file', $file->id, ['name' => $file->original_name], $request);

        return response()->json(['data' => new StoredFileResource($file)]);
    }

    public function restore(Request $request, StoredFile $file): JsonResponse
    {
        if (! $this->destructiveAllowed($request, $file) || $file->state !== StoredFile::STATE_TRASHED) {
            return $this->notFound();
        }

        $file = $this->files->restore($file);
        $this->audit->record($request->user(), 'file.restored', 'file', $file->id, ['name' => $file->original_name], $request);

        return response()->json(['data' => new StoredFileResource($file)]);
    }

    public function purge(Request $request, StoredFile $file): JsonResponse
    {
        if (! $this->destructiveAllowed($request, $file) || $file->state !== StoredFile::STATE_TRASHED) {
            return $this->notFound();
        }

        $file = $this->files->purge($file);
        $this->audit->record($request->user(), 'file.purged', 'file', $file->id, ['name' => $file->original_name], $request);

        return response()->json(['data' => new StoredFileResource($file)]);
    }

    /** Archive / un-archive a WHOLE folder with one action (KM / Admin). */
    public function archiveFolder(ArchiveFolderRequest $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validated();
        $folderPath = $this->files->normalizeFolderPath($data['folder_path']);

        // Folder management is a department-level action by Admin / KM.
        // The level passed is "public" on purpose: archiving is not
        // reading content, so per-file clearance does not apply here —
        // department scope and role are what can() must enforce.
        if (! $this->authz->can($user, 'files.archive_folder', [
            'department_id' => $data['department_id'],
            'confidentiality_level' => 'public',
        ])) {
            return $this->forbidden();
        }

        $count = $this->files->setFolderArchived($data['department_id'], $folderPath, (bool) $data['archive']);

        $this->audit->record($user, $data['archive'] ? 'file.folder_archived' : 'file.folder_unarchived', 'folder', null, [
            'department_id' => $data['department_id'],
            'folder_path' => $folderPath,
            'files_affected' => $count,
        ], $request);

        return response()->json(['data' => [
            'folder_path' => $folderPath,
            'archived' => (bool) $data['archive'],
            'files_affected' => $count,
        ]]);
    }

    private function readable(Request $request, StoredFile $file): bool
    {
        return $file->state !== StoredFile::STATE_PURGED
            && $this->authz->can($request->user(), 'files.read', $file);
    }

    /**
     * Trash / restore / purge are destructive: only the owner, or an
     * Admin / Knowledge Manager acting in scope, may do them.
     */
    private function destructiveAllowed(Request $request, StoredFile $file): bool
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'files.delete', $file)) {
            return false;
        }

        return (int) $file->owner_id === (int) $user->id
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
        return response()->json([
            'code' => 'not_found',
            'message' => 'Not available.',
        ], 404);
    }
}
