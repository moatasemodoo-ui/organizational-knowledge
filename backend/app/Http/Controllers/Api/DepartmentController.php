<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\CreateDepartmentRequest;
use App\Models\Department;
use App\Services\AuditService;
use App\Services\AuthorizationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Departments: tree view for everyone, create/archive for the System
 * Administrator and Knowledge Manager. Archiving is blocked while a
 * department still has active sub-departments — the blocker is returned
 * in-screen with the fix (archive the sub-departments first).
 */
class DepartmentController extends Controller
{
    public function __construct(
        private AuthorizationService $authz,
        private AuditService $audit,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'departments.view')) {
            return $this->forbidden();
        }

        $tree = Department::whereNull('parent_id')
            ->orderBy('name')
            ->get()
            ->map(fn (Department $department) => $department->toTreeArray())
            ->all();

        return response()->json(['data' => $tree]);
    }

    public function store(CreateDepartmentRequest $request): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'departments.create')) {
            return $this->forbidden();
        }

        $department = Department::create($request->validated());

        $this->audit->record($request->user(), 'department.created', 'department', $department->id, [
            'name' => $department->name,
            'parent_id' => $department->parent_id,
        ], $request);

        return response()->json(['data' => $department->toTreeArray()], 201);
    }

    public function archive(Request $request, Department $department): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'departments.archive')) {
            return $this->forbidden();
        }

        if ($department->isArchived()) {
            return response()->json([
                'code' => 'already_archived',
                'message' => 'This department is already archived.',
            ], 422);
        }

        $activeChildren = $department->activeChildren()->orderBy('name')->pluck('name')->all();

        if ($activeChildren !== []) {
            return response()->json([
                'code' => 'has_active_sub_departments',
                'message' => 'This department still has active sub-departments. Archive them first, then archive this department.',
                'blockers' => $activeChildren,
            ], 422);
        }

        $department->update(['archived_at' => now()]);

        $this->audit->record($request->user(), 'department.archived', 'department', $department->id, [
            'name' => $department->name,
        ], $request);

        return response()->json(['data' => $department->fresh()->toTreeArray()]);
    }

    private function forbidden(): JsonResponse
    {
        return response()->json([
            'code' => 'forbidden',
            'message' => 'You are not allowed to do this.',
        ], 403);
    }
}
