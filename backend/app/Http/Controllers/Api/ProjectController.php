<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProjectRequest;
use App\Http\Requests\UpdateProjectRequest;
use App\Http\Resources\ProjectResource;
use App\Models\Document;
use App\Models\Note;
use App\Models\Notification;
use App\Models\Project;
use App\Models\StoredFile;
use App\Models\User;
use App\Services\AuditService;
use App\Services\AuthorizationService;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Lightweight Projects (Module PR-01): authorized containers with title,
 * optional description, owning department, responsible owner,
 * confidentiality level, and active/archived status.
 */
class ProjectController extends Controller
{
    public function __construct(
        private AuthorizationService $authz,
        private AuditService $audit,
        private NotificationService $notifications,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'projects.view')) {
            return $this->forbidden();
        }

        $archived = $request->query('archived');
        $status = $request->query('status');

        $query = Project::with(['department', 'owner'])
            ->withCount([
                'notes' => fn ($q) => $q->whereNull('trashed_at'),
                'files' => fn ($q) => $q->whereNotIn('state', [StoredFile::STATE_TRASHED, StoredFile::STATE_PURGED]),
                'documents',
            ])
            ->whereIn('department_id', $user->accessibleDepartmentIds());

        if ($status === 'archived' || ($archived !== 'all' && $request->boolean('archived'))) {
            $query->whereNotNull('archived_at');
        } elseif ($archived !== 'all' && $status !== 'all') {
            $query->whereNull('archived_at');
        }

        if ($request->filled('department_id')) {
            $query->where('department_id', $request->integer('department_id'));
        }
        if ($request->filled('search')) {
            $term = '%'.$request->string('search').'%';
            $query->where(fn ($q) => $q->where('name', 'like', $term)->orWhere('description', 'like', $term));
        }

        $projects = $query->orderBy('name')->get()
            ->filter(fn (Project $p) => $this->authz->can($user, 'projects.view', [
                'department_id' => $p->department_id,
                'confidentiality_level' => $p->confidentiality_level ?? User::CLEARANCE_INTERNAL,
                'status' => $p->isArchived() ? 'archived' : 'active',
            ]))
            ->values();

        return response()->json(['data' => ProjectResource::collection($projects)]);
    }

    public function owners(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'projects.manage')) {
            return $this->forbidden();
        }

        $departmentId = $request->filled('department_id') ? $request->integer('department_id') : null;
        $users = User::with('department')
            ->where('status', User::STATUS_ACTIVE)
            ->orderBy('full_name')
            ->get()
            ->filter(function (User $candidate) use ($departmentId) {
                if ($departmentId === null) {
                    return true;
                }

                return in_array($departmentId, $candidate->accessibleDepartmentIds(), true);
            })
            ->map(fn (User $u) => [
                'id' => $u->id,
                'username' => $u->username,
                'full_name' => $u->full_name,
                'department_id' => $u->department_id,
                'department_name' => $u->department?->name,
                'clearance' => $u->clearance,
            ])
            ->values();

        return response()->json(['data' => $users]);
    }

    public function show(Request $request, Project $project): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'projects.view', [
            'department_id' => $project->department_id,
            'confidentiality_level' => $project->confidentiality_level ?? User::CLEARANCE_INTERNAL,
            'status' => $project->isArchived() ? 'archived' : 'active',
        ])) {
            return $this->notFound();
        }

        $project->load(['department', 'owner'])->loadCount([
            'notes' => fn ($q) => $q->whereNull('trashed_at'),
            'files' => fn ($q) => $q->whereNotIn('state', [StoredFile::STATE_TRASHED, StoredFile::STATE_PURGED]),
            'documents',
        ]);

        $notes = Note::where('project_id', $project->id)
            ->whereNull('trashed_at')
            ->orderByDesc('updated_at')
            ->limit(50)
            ->get()
            ->filter(fn (Note $n) => $this->authz->can($user, 'notes.read', $n))
            ->map(fn (Note $n) => [
                'id' => $n->id,
                'title' => $n->title,
                'confidentiality_level' => $n->confidentiality_level,
                'updated_at' => $n->updated_at?->toISOString(),
            ])
            ->values();

        $files = StoredFile::where('project_id', $project->id)
            ->whereNotIn('state', [StoredFile::STATE_TRASHED, StoredFile::STATE_PURGED])
            ->orderBy('original_name')
            ->limit(50)
            ->get()
            ->filter(fn (StoredFile $f) => $this->authz->can($user, 'files.read', $f))
            ->map(fn (StoredFile $f) => [
                'id' => $f->id,
                'original_name' => $f->original_name,
                'state' => $f->state,
                'confidentiality_level' => $f->confidentiality_level,
            ])
            ->values();

        $documents = Document::where('project_id', $project->id)
            ->orderByDesc('updated_at')
            ->limit(50)
            ->get()
            ->filter(fn (Document $d) => $this->authz->can($user, 'documents.read', $d))
            ->map(fn (Document $d) => [
                'id' => $d->id,
                'title' => $d->title,
                'status' => $d->status,
                'confidentiality_level' => $d->confidentiality_level,
            ])
            ->values();

        return response()->json([
            'data' => array_merge(
                (new ProjectResource($project))->toArray($request),
                [
                    'notes' => $notes,
                    'files' => $files,
                    'documents' => $documents,
                ],
            ),
        ]);
    }

    public function store(StoreProjectRequest $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validated();
        $level = $data['confidentiality_level'] ?? User::CLEARANCE_INTERNAL;

        if (! $this->authz->can($user, 'projects.manage', [
            'department_id' => $data['department_id'],
            'confidentiality_level' => $level,
        ])) {
            return $this->forbidden();
        }

        $ownerId = $data['owner_id'] ?? $user->id;
        $owner = User::find($ownerId);
        if ($owner === null || $owner->status !== User::STATUS_ACTIVE
            || ! in_array((int) $data['department_id'], $owner->accessibleDepartmentIds(), true)
            || $owner->clearanceRank() < (User::CLEARANCE_RANK[$level] ?? 0)
        ) {
            return response()->json([
                'code' => 'invalid_owner',
                'message' => 'The responsible owner must be an active user with access to the project department and confidentiality level.',
            ], 422);
        }

        $description = isset($data['description']) && trim($data['description']) !== ''
            ? trim($data['description'])
            : null;

        $project = Project::create([
            'name' => trim($data['name']),
            'description' => $description,
            'department_id' => $data['department_id'],
            'owner_id' => $owner->id,
            'confidentiality_level' => $level,
        ]);

        $this->audit->record($user, 'project.created', 'project', $project->id, [
            'name' => $project->name,
            'department_id' => $project->department_id,
            'owner_id' => $project->owner_id,
            'confidentiality_level' => $project->confidentiality_level,
        ], $request);

        return response()->json(['data' => new ProjectResource($project->load(['department', 'owner']))], 201);
    }

    public function update(UpdateProjectRequest $request, Project $project): JsonResponse
    {
        $user = $request->user();
        if ($project->isArchived()) {
            return response()->json([
                'code' => 'project_archived',
                'message' => 'Archived projects are read-only and cannot be modified.',
            ], 422);
        }

        if (! $this->authz->can($user, 'projects.manage', [
            'department_id' => $project->department_id,
            'confidentiality_level' => $project->confidentiality_level ?? User::CLEARANCE_INTERNAL,
        ])) {
            return $this->notFound();
        }

        $data = $request->validated();
        $newDeptId = (int) ($data['department_id'] ?? $project->department_id);
        $newLevel = $data['confidentiality_level'] ?? ($project->confidentiality_level ?? User::CLEARANCE_INTERNAL);

        if (! $this->authz->can($user, 'projects.manage', [
            'department_id' => $newDeptId,
            'confidentiality_level' => $newLevel,
        ])) {
            return $this->forbidden();
        }

        if ($newDeptId !== (int) $project->department_id) {
            $conflicts = [];
            Note::where('project_id', $project->id)->where('department_id', '!=', $newDeptId)->whereNull('trashed_at')
                ->pluck('title')->each(function ($title) use (&$conflicts) { $conflicts[] = $title; });
            StoredFile::where('project_id', $project->id)->where('department_id', '!=', $newDeptId)
                ->whereNotIn('state', [StoredFile::STATE_TRASHED, StoredFile::STATE_PURGED])
                ->pluck('original_name')->each(function ($name) use (&$conflicts) { $conflicts[] = $name; });
            Document::where('project_id', $project->id)->where('department_id', '!=', $newDeptId)
                ->pluck('title')->each(function ($title) use (&$conflicts) { $conflicts[] = $title; });

            if (count($conflicts) > 0) {
                $this->audit->record($user, 'project.update_rejected', 'project', $project->id, [
                    'reason' => 'department_conflict',
                    'conflicts' => $conflicts,
                ], $request);

                return response()->json([
                    'code' => 'department_conflict',
                    'message' => 'Cannot move project department while associated items belong to the previous department.',
                    'blockers' => $conflicts,
                ], 422);
            }
        }

        $newOwnerId = (int) ($data['owner_id'] ?? $project->owner_id);
        $owner = User::find($newOwnerId);
        if ($owner === null || $owner->status !== User::STATUS_ACTIVE
            || ! in_array($newDeptId, $owner->accessibleDepartmentIds(), true)
            || $owner->clearanceRank() < (User::CLEARANCE_RANK[$newLevel] ?? 0)
        ) {
            return response()->json([
                'code' => 'invalid_owner',
                'message' => 'The responsible owner must be an active user with access to the project department and confidentiality level.',
            ], 422);
        }

        $before = [
            'name' => $project->name,
            'description' => $project->description,
            'department_id' => $project->department_id,
            'owner_id' => $project->owner_id,
            'confidentiality_level' => $project->confidentiality_level,
        ];

        $project->update([
            'name' => array_key_exists('name', $data) ? trim($data['name']) : $project->name,
            'description' => array_key_exists('description', $data)
                ? ($data['description'] !== null && trim($data['description']) !== '' ? trim($data['description']) : null)
                : $project->description,
            'department_id' => $newDeptId,
            'owner_id' => $newOwnerId,
            'confidentiality_level' => $newLevel,
        ]);

        $this->audit->record($user, 'project.updated', 'project', $project->id, [
            'before' => $before,
            'after' => [
                'name' => $project->name,
                'description' => $project->description,
                'department_id' => $project->department_id,
                'owner_id' => $project->owner_id,
                'confidentiality_level' => $project->confidentiality_level,
            ],
        ], $request);

        return response()->json(['data' => new ProjectResource($project->fresh()->load(['department', 'owner']))]);
    }

    public function archive(Request $request, Project $project): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'projects.manage', [
            'department_id' => $project->department_id,
            'confidentiality_level' => $project->confidentiality_level ?? User::CLEARANCE_INTERNAL,
        ])) {
            return $this->notFound();
        }

        $data = $request->validate([
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        $project->update(['archived_at' => now()]);
        $this->audit->record($user, 'project.archived', 'project', $project->id, [
            'name' => $project->name,
            'reason' => $data['reason'] ?? null,
        ], $request);

        $owner = $project->owner;
        if ($owner !== null && (int) $owner->id !== (int) $user->id) {
            $this->notifications->notify(
                $owner,
                Notification::TYPE_PROJECT_ARCHIVED,
                'تمت أرشفة مشروع',
                'تمت أرشفة مشروع «'.$project->name.'».',
                ['project_id' => $project->id],
            );
        }

        return response()->json(['data' => new ProjectResource($project->fresh()->load(['department', 'owner']))]);
    }

    public function destroy(Request $request, Project $project): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'projects.manage', [
            'department_id' => $project->department_id,
            'confidentiality_level' => $project->confidentiality_level ?? User::CLEARANCE_INTERNAL,
        ])) {
            return $this->notFound();
        }

        $snapshot = [
            'name' => $project->name,
            'department_id' => $project->department_id,
            'owner_id' => $project->owner_id,
        ];
        $id = $project->id;
        $project->delete();

        $this->audit->record($user, 'project.deleted', 'project', $id, $snapshot, $request);

        return response()->json(null, 204);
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
