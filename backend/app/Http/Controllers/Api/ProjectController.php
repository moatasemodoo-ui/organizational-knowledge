<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProjectRequest;
use App\Http\Resources\ProjectResource;
use App\Models\Project;
use App\Services\AuditService;
use App\Services\AuthorizationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Projects (minimal, Phase 2): a named container in one department that
 * notes and files may belong to. Creating/archiving needs the
 * manage_projects capability (or Admin / Knowledge Manager).
 */
class ProjectController extends Controller
{
    public function __construct(
        private AuthorizationService $authz,
        private AuditService $audit,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'projects.view')) {
            return $this->forbidden();
        }

        $projects = Project::with(['department', 'owner'])
            ->whereIn('department_id', $user->accessibleDepartmentIds())
            ->when(! $request->boolean('archived'), fn ($q) => $q->whereNull('archived_at'))
            ->orderBy('name')
            ->get();

        return response()->json(['data' => ProjectResource::collection($projects)]);
    }

    public function store(StoreProjectRequest $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validated();

        if (! $this->authz->can($user, 'projects.manage', [
            'department_id' => $data['department_id'],
            'confidentiality_level' => 'public',
        ])) {
            return $this->forbidden();
        }

        $project = Project::create([
            'name' => $data['name'],
            'department_id' => $data['department_id'],
            'owner_id' => $user->id,
        ]);

        $this->audit->record($user, 'project.created', 'project', $project->id, [
            'name' => $project->name,
        ], $request);

        return response()->json(['data' => new ProjectResource($project->load(['department', 'owner']))], 201);
    }

    public function archive(Request $request, Project $project): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'projects.manage', [
            'department_id' => $project->department_id,
            'confidentiality_level' => 'public',
        ])) {
            return $this->notFound();
        }

        $project->update(['archived_at' => now()]);
        $this->audit->record($user, 'project.archived', 'project', $project->id, [
            'name' => $project->name,
        ], $request);

        return response()->json(['data' => new ProjectResource($project->fresh()->load(['department', 'owner']))]);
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
