<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\CreateDepartmentRequest;
use App\Models\Department;
use App\Services\AuthorizationService;
use App\Services\DepartmentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Departments (SC-02): tree view for everyone; create, rename, move, and
 * archive exclusively for System Administrator with a mandatory reason and
 * guided in-screen blocker resolution. Permanent deletion does not exist.
 */
class DepartmentController extends Controller
{
    public function __construct(
        private AuthorizationService $authz,
        private DepartmentService $departments,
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

        $department = $this->departments->create($request->user(), $request->validated(), $request);

        return response()->json(['data' => $department->toTreeArray()], 201);
    }

    public function update(Request $request, Department $department): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'departments.rename')) {
            return $this->forbidden();
        }

        $input = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'name_ar' => ['nullable', 'string', 'max:255'],
            'name_en' => ['nullable', 'string', 'max:255'],
            'reason' => ['required', 'string', 'max:500'],
        ]);

        $updated = $this->departments->rename($request->user(), $department, $input, $request);

        return response()->json(['data' => $updated->toTreeArray()]);
    }

    public function movePreview(Request $request, Department $department): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'departments.move')) {
            return $this->forbidden();
        }

        $raw = $request->query('parent_id');
        $targetParentId = ($raw === null || $raw === '' || $raw === 'null') ? null : (int) $raw;

        $preview = $this->departments->movePreview($department, $targetParentId);

        return response()->json(['data' => $preview]);
    }

    public function move(Request $request, Department $department): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'departments.move')) {
            return $this->forbidden();
        }

        $input = $request->validate([
            'parent_id' => ['nullable', 'integer', 'exists:departments,id'],
            'reason' => ['required', 'string', 'max:500'],
        ]);

        $targetParentId = array_key_exists('parent_id', $input) && $input['parent_id'] !== null
            ? (int) $input['parent_id']
            : null;

        $moved = $this->departments->move($request->user(), $department, $targetParentId, $input['reason'], $request);

        return response()->json(['data' => $moved->toTreeArray()]);
    }

    public function archiveCheck(Request $request, Department $department): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'departments.archive')) {
            return $this->forbidden();
        }

        return response()->json([
            'data' => $this->departments->archiveBlockers($department),
        ]);
    }

    public function resolveBlockers(Request $request, Department $department): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'departments.archive')) {
            return $this->forbidden();
        }

        $input = $request->validate([
            'action' => ['required', 'string', 'in:reassign_users,move_projects,archive_projects,return_documents_to_draft'],
            'target_department_id' => ['nullable', 'integer', 'exists:departments,id'],
            'user_ids' => ['nullable', 'array'],
            'user_ids.*' => ['integer'],
            'project_ids' => ['nullable', 'array'],
            'project_ids.*' => ['integer'],
            'document_ids' => ['nullable', 'array'],
            'document_ids.*' => ['integer'],
            'reason' => ['required', 'string', 'max:500'],
        ]);

        $blockers = $this->departments->resolveBlocker($request->user(), $department, $input, $request);

        return response()->json(['data' => $blockers]);
    }

    public function archive(Request $request, Department $department): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'departments.archive')) {
            return $this->forbidden();
        }

        $input = $request->validate([
            'reason' => ['required', 'string', 'max:500'],
        ]);

        $result = $this->departments->archive($request->user(), $department, $input['reason'], $request);

        if (! $result['ok']) {
            return response()->json([
                'code' => $result['code'],
                'message' => $result['message'],
                'blockers' => $result['blockers'] ?? [],
                'blocker_details' => $result['blocker_details'] ?? null,
            ], 422);
        }

        return response()->json(['data' => $result['department']->toTreeArray()]);
    }

    private function forbidden(): JsonResponse
    {
        return response()->json([
            'code' => 'forbidden',
            'message' => 'You are not allowed to do this.',
        ], 403);
    }
}
