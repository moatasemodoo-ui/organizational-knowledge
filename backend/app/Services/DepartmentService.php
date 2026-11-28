<?php

namespace App\Services;

use App\Models\Department;
use App\Models\Document;
use App\Models\Project;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Department lifecycle (SC-02): create, rename, move with scope preview,
 * archive blocker inspection, in-screen guided resolution, and archive.
 */
class DepartmentService
{
    public function __construct(
        private AuditService $audit,
    ) {
    }

    public function create(User $actor, array $input, ?Request $request = null): Department
    {
        $reason = $this->requireNonWhitespace($input['reason'] ?? null, 'reason', 500, 'A reason (1-500 characters) is required.');
        $name = $this->requireNonWhitespace($input['name'] ?? null, 'name', 255, 'Department name must contain at least one non-whitespace character.');
        $description = $this->optionalNonWhitespace($input['description'] ?? null, 'description', 2000);
        $nameAr = $this->optionalNonWhitespace($input['name_ar'] ?? null, 'name_ar', 255);
        $nameEn = $this->optionalNonWhitespace($input['name_en'] ?? null, 'name_en', 255);

        $parentId = isset($input['parent_id']) && $input['parent_id'] !== '' ? (int) $input['parent_id'] : null;
        if ($parentId !== null) {
            $parent = Department::find($parentId);
            if ($parent === null || $parent->isArchived()) {
                throw ValidationException::withMessages([
                    'parent_id' => ['Parent department must be an Active department.'],
                ]);
            }
        }

        $this->assertSiblingUnique($name, $parentId);

        return DB::transaction(function () use ($actor, $name, $description, $nameAr, $nameEn, $parentId, $reason, $request) {
            $department = Department::create([
                'name' => $name,
                'description' => $description,
                'name_ar' => $nameAr,
                'name_en' => $nameEn,
                'parent_id' => $parentId,
            ]);

            $this->audit->record($actor, 'department.created', 'department', $department->id, [
                'name' => $department->name,
                'description' => $department->description,
                'name_ar' => $department->name_ar,
                'name_en' => $department->name_en,
                'parent_id' => $department->parent_id,
                'reason' => $reason,
                'outcome' => 'success',
            ], $request);

            return $department;
        });
    }

    public function rename(User $actor, Department $department, array $input, ?Request $request = null): Department
    {
        $reason = $this->requireNonWhitespace($input['reason'] ?? null, 'reason', 500, 'A reason (1-500 characters) is required.');

        if ($department->isArchived()) {
            throw ValidationException::withMessages([
                'department' => ['Archived departments cannot be renamed.'],
            ]);
        }

        $name = $this->requireNonWhitespace($input['name'] ?? null, 'name', 255, 'Department name must contain at least one non-whitespace character.');
        $description = array_key_exists('description', $input)
            ? $this->optionalNonWhitespace($input['description'], 'description', 2000)
            : $department->description;
        $nameAr = array_key_exists('name_ar', $input)
            ? $this->optionalNonWhitespace($input['name_ar'], 'name_ar', 255)
            : $department->name_ar;
        $nameEn = array_key_exists('name_en', $input)
            ? $this->optionalNonWhitespace($input['name_en'], 'name_en', 255)
            : $department->name_en;

        $this->assertSiblingUnique($name, $department->parent_id, $department->id);

        $before = [
            'name' => $department->name,
            'description' => $department->description,
            'name_ar' => $department->name_ar,
            'name_en' => $department->name_en,
        ];

        return DB::transaction(function () use ($actor, $department, $name, $description, $nameAr, $nameEn, $before, $reason, $request) {
            $department->update([
                'name' => $name,
                'description' => $description,
                'name_ar' => $nameAr,
                'name_en' => $nameEn,
            ]);

            $this->audit->record($actor, 'department.renamed', 'department', $department->id, [
                'before' => $before,
                'after' => [
                    'name' => $department->name,
                    'description' => $department->description,
                    'name_ar' => $department->name_ar,
                    'name_en' => $department->name_en,
                ],
                'reason' => $reason,
                'outcome' => 'success',
            ], $request);

            return $department->fresh();
        });
    }

    /**
     * Validate move target & calculate users losing or gaining access to the moved subtree (SC-02.7).
     *
     * @return array{
     *   current_parent_id: ?int,
     *   target_parent_id: ?int,
     *   current_parent_name: ?string,
     *   target_parent_name: ?string,
     *   moved_subtree_departments: list<array{id:int, name:string}>,
     *   losing_access_users: list<array{id:int, username:string, full_name:string, department_id:int, department_name:string}>,
     *   gaining_access_users: list<array{id:int, username:string, full_name:string, department_id:int, department_name:string}>
     * }
     */
    public function movePreview(Department $department, ?int $targetParentId): array
    {
        if ($department->isArchived()) {
            throw ValidationException::withMessages([
                'department' => ['Archived departments cannot be moved.'],
            ]);
        }

        $currentParentId = $department->parent_id ? (int) $department->parent_id : null;
        if ($targetParentId === $currentParentId) {
            throw ValidationException::withMessages([
                'parent_id' => ['Select a destination parent that differs from the current parent.'],
            ]);
        }

        $targetParent = null;
        if ($targetParentId !== null) {
            $targetParent = Department::find($targetParentId);
            if ($targetParent === null || $targetParent->isArchived()) {
                throw ValidationException::withMessages([
                    'parent_id' => ['Destination parent must be an Active department.'],
                ]);
            }

            if ((int) $targetParent->id === (int) $department->id) {
                throw ValidationException::withMessages([
                    'parent_id' => ['A department cannot be moved under itself.'],
                ]);
            }

            $descendantIds = $this->allDescendantIds($department);
            if (in_array((int) $targetParent->id, $descendantIds, true)) {
                throw ValidationException::withMessages([
                    'parent_id' => ['A department cannot be moved under one of its descendants.'],
                ]);
            }
        }

        // Moving cannot produce duplicate sibling names under the new parent (SC-02.4).
        $this->assertSiblingUnique($department->name, $targetParentId, $department->id);

        $subtreeIds = array_values(array_unique(array_merge(
            [(int) $department->id],
            $department->activeDescendantIds()
        )));

        $oldAncestors = $this->activeAncestorIds($currentParentId);
        $newAncestors = $this->activeAncestorIds($targetParentId);

        $losingDeptIds = array_values(array_diff($oldAncestors, $newAncestors));
        $gainingDeptIds = array_values(array_diff($newAncestors, $oldAncestors));

        $losingUsers = $losingDeptIds === [] ? [] : User::with('department')
            ->whereIn('department_id', $losingDeptIds)
            ->whereNotIn('status', [User::STATUS_DISABLED, User::STATUS_ARCHIVED])
            ->orderBy('full_name')
            ->get()
            ->map(fn (User $u) => [
                'id' => $u->id,
                'username' => $u->username,
                'full_name' => $u->full_name,
                'department_id' => $u->department_id,
                'department_name' => $u->department?->name ?? '',
            ])
            ->all();

        $gainingUsers = $gainingDeptIds === [] ? [] : User::with('department')
            ->whereIn('department_id', $gainingDeptIds)
            ->whereNotIn('status', [User::STATUS_DISABLED, User::STATUS_ARCHIVED])
            ->orderBy('full_name')
            ->get()
            ->map(fn (User $u) => [
                'id' => $u->id,
                'username' => $u->username,
                'full_name' => $u->full_name,
                'department_id' => $u->department_id,
                'department_name' => $u->department?->name ?? '',
            ])
            ->all();

        $subtreeDepts = Department::whereIn('id', $subtreeIds)
            ->orderBy('name')
            ->get(['id', 'name', 'name_ar', 'name_en'])
            ->map(fn (Department $d) => [
                'id' => $d->id,
                'name' => $d->name,
                'name_ar' => $d->name_ar,
                'name_en' => $d->name_en,
            ])
            ->all();

        return [
            'current_parent_id' => $currentParentId,
            'target_parent_id' => $targetParentId,
            'current_parent_name' => $currentParentId ? Department::find($currentParentId)?->name : null,
            'target_parent_name' => $targetParent?->name,
            'moved_subtree_departments' => $subtreeDepts,
            'losing_access_users' => $losingUsers,
            'gaining_access_users' => $gainingUsers,
        ];
    }

    public function move(User $actor, Department $department, ?int $targetParentId, ?string $rawReason, ?Request $request = null): Department
    {
        $reason = $this->requireNonWhitespace($rawReason, 'reason', 500, 'A reason (1-500 characters) is required.');
        $preview = $this->movePreview($department, $targetParentId);

        return DB::transaction(function () use ($actor, $department, $targetParentId, $preview, $reason, $request) {
            $department->update(['parent_id' => $targetParentId]);

            $this->audit->record($actor, 'department.moved', 'department', $department->id, [
                'name' => $department->name,
                'previous_parent_id' => $preview['current_parent_id'],
                'new_parent_id' => $targetParentId,
                'losing_access_user_ids' => array_column($preview['losing_access_users'], 'id'),
                'gaining_access_user_ids' => array_column($preview['gaining_access_users'], 'id'),
                'reason' => $reason,
                'outcome' => 'success',
            ], $request);

            return $department->fresh();
        });
    }

    /**
     * Inspect all archive blockers for a department (SC-02.8).
     */
    public function archiveBlockers(Department $department): array
    {
        $activeChildren = $department->activeChildren()
            ->orderBy('name')
            ->get(['id', 'name', 'name_ar', 'name_en'])
            ->map(fn (Department $d) => [
                'id' => $d->id,
                'name' => $d->name,
                'name_ar' => $d->name_ar,
                'name_en' => $d->name_en,
            ])
            ->all();

        $users = User::where('department_id', $department->id)
            ->whereNotIn('status', [User::STATUS_DISABLED, User::STATUS_ARCHIVED])
            ->orderBy('full_name')
            ->get(['id', 'username', 'full_name', 'status', 'role'])
            ->map(fn (User $u) => [
                'id' => $u->id,
                'username' => $u->username,
                'full_name' => $u->full_name,
                'status' => $u->status,
                'role' => $u->role,
            ])
            ->all();

        $activeProjects = Project::where('department_id', $department->id)
            ->whereNull('archived_at')
            ->orderBy('name')
            ->get(['id', 'name', 'confidentiality_level'])
            ->map(fn (Project $p) => [
                'id' => $p->id,
                'name' => $p->name,
                'confidentiality_level' => $p->confidentiality_level,
            ])
            ->all();

        $inReviewDocs = Document::where('department_id', $department->id)
            ->where('status', Document::STATUS_IN_REVIEW)
            ->orderBy('title')
            ->get(['id', 'title', 'version_number'])
            ->map(fn (Document $d) => [
                'id' => $d->id,
                'title' => $d->title,
                'version_number' => $d->version_number,
            ])
            ->all();

        $excludedIds = array_merge([(int) $department->id], $this->allDescendantIds($department));
        $candidateDestinations = Department::whereNull('archived_at')
            ->whereNotIn('id', $excludedIds)
            ->orderBy('name')
            ->get(['id', 'name', 'name_ar', 'name_en'])
            ->map(fn (Department $d) => [
                'id' => $d->id,
                'name' => $d->name,
                'name_ar' => $d->name_ar,
                'name_en' => $d->name_en,
            ])
            ->all();

        $canArchive = $activeChildren === [] && $users === [] && $activeProjects === [] && $inReviewDocs === [];

        return [
            'can_archive' => $canArchive,
            'active_children' => $activeChildren,
            'users' => $users,
            'active_projects' => $activeProjects,
            'in_review_documents' => $inReviewDocs,
            'candidate_destinations' => $candidateDestinations,
        ];
    }

    /**
     * Resolve archive blockers atomically from inside the Settings screen (SC-02.9).
     */
    public function resolveBlocker(User $actor, Department $department, array $input, ?Request $request = null): array
    {
        if ($department->isArchived()) {
            throw ValidationException::withMessages([
                'department' => ['This department is already archived.'],
            ]);
        }

        $reason = $this->requireNonWhitespace($input['reason'] ?? null, 'reason', 500, 'A reason (1-500 characters) is required.');
        $action = (string) ($input['action'] ?? '');

        DB::transaction(function () use ($actor, $department, $action, $input, $reason, $request) {
            if ($action === 'reassign_users') {
                $dest = $this->requireValidDestination($department, $input['target_department_id'] ?? null);
                $query = User::where('department_id', $department->id)
                    ->whereNotIn('status', [User::STATUS_DISABLED, User::STATUS_ARCHIVED]);
                if (! empty($input['user_ids']) && is_array($input['user_ids'])) {
                    $query->whereIn('id', array_map('intval', $input['user_ids']));
                }
                $affectedIds = $query->pluck('id')->all();
                User::whereIn('id', $affectedIds)->update(['department_id' => $dest->id]);

                $this->audit->record($actor, 'department.blocker_users_reassigned', 'department', $department->id, [
                    'target_department_id' => $dest->id,
                    'user_ids' => $affectedIds,
                    'reason' => $reason,
                ], $request);
            } elseif ($action === 'move_projects') {
                $dest = $this->requireValidDestination($department, $input['target_department_id'] ?? null);
                $query = Project::where('department_id', $department->id)->whereNull('archived_at');
                if (! empty($input['project_ids']) && is_array($input['project_ids'])) {
                    $query->whereIn('id', array_map('intval', $input['project_ids']));
                }
                $affectedIds = $query->pluck('id')->all();
                Project::whereIn('id', $affectedIds)->update(['department_id' => $dest->id]);

                $this->audit->record($actor, 'department.blocker_projects_moved', 'department', $department->id, [
                    'target_department_id' => $dest->id,
                    'project_ids' => $affectedIds,
                    'reason' => $reason,
                ], $request);
            } elseif ($action === 'archive_projects') {
                $query = Project::where('department_id', $department->id)->whereNull('archived_at');
                if (! empty($input['project_ids']) && is_array($input['project_ids'])) {
                    $query->whereIn('id', array_map('intval', $input['project_ids']));
                }
                $affectedIds = $query->pluck('id')->all();
                Project::whereIn('id', $affectedIds)->update(['archived_at' => now()]);

                $this->audit->record($actor, 'department.blocker_projects_archived', 'department', $department->id, [
                    'project_ids' => $affectedIds,
                    'reason' => $reason,
                ], $request);
            } elseif ($action === 'return_documents_to_draft') {
                $query = Document::where('department_id', $department->id)
                    ->where('status', Document::STATUS_IN_REVIEW);
                if (! empty($input['document_ids']) && is_array($input['document_ids'])) {
                    $query->whereIn('id', array_map('intval', $input['document_ids']));
                }
                $affectedIds = $query->pluck('id')->all();
                Document::whereIn('id', $affectedIds)->update([
                    'status' => Document::STATUS_DRAFT,
                    'submitted_at' => null,
                    'claimed_by' => null,
                    'claimed_at' => null,
                    'rejection_reason' => $reason,
                ]);

                $this->audit->record($actor, 'department.blocker_documents_returned', 'department', $department->id, [
                    'document_ids' => $affectedIds,
                    'reason' => $reason,
                ], $request);
            } else {
                throw ValidationException::withMessages([
                    'action' => ['Unsupported blocker resolution action.'],
                ]);
            }
        });

        return $this->archiveBlockers($department->fresh());
    }

    /**
     * Archive the department once all blockers are clear (SC-02.8, SC-02.11).
     *
     * @return array{ok: bool, code?: string, message?: string, blockers?: list<string>, blocker_details?: array, department?: Department}
     */
    public function archive(User $actor, Department $department, ?string $rawReason, ?Request $request = null): array
    {
        $reason = $this->requireNonWhitespace($rawReason, 'reason', 500, 'A reason (1-500 characters) is required.');

        if ($department->isArchived()) {
            return [
                'ok' => false,
                'code' => 'already_archived',
                'message' => 'This department is already archived.',
            ];
        }

        $details = $this->archiveBlockers($department);

        if ($details['active_children'] !== []) {
            $names = array_column($details['active_children'], 'name');
            $this->audit->record($actor, 'department.archive_rejected', 'department', $department->id, [
                'name' => $department->name,
                'reason' => $reason,
                'code' => 'has_active_sub_departments',
                'outcome' => 'rejected',
            ], $request);

            return [
                'ok' => false,
                'code' => 'has_active_sub_departments',
                'message' => 'This department still has active sub-departments. Resolve them first, then archive this department.',
                'blockers' => $names,
                'blocker_details' => $details,
            ];
        }

        if ($details['users'] !== []) {
            $names = array_map(fn (array $u) => "{$u['full_name']} ({$u['username']})", $details['users']);
            $this->audit->record($actor, 'department.archive_rejected', 'department', $department->id, [
                'name' => $department->name,
                'reason' => $reason,
                'code' => 'users_without_active_department',
                'outcome' => 'rejected',
            ], $request);

            return [
                'ok' => false,
                'code' => 'users_without_active_department',
                'message' => 'Archiving this department would leave active users without an active department membership. Reassign them first.',
                'blockers' => $names,
                'blocker_details' => $details,
            ];
        }

        if ($details['active_projects'] !== [] || $details['in_review_documents'] !== []) {
            $names = array_merge(
                array_column($details['active_projects'], 'name'),
                array_column($details['in_review_documents'], 'title'),
            );
            $this->audit->record($actor, 'department.archive_rejected', 'department', $department->id, [
                'name' => $department->name,
                'reason' => $reason,
                'code' => 'has_active_work',
                'outcome' => 'rejected',
            ], $request);

            return [
                'ok' => false,
                'code' => 'has_active_work',
                'message' => 'This department still has active projects or in-review documents. Resolve them first, then archive this department.',
                'blockers' => $names,
                'blocker_details' => $details,
            ];
        }

        $archived = DB::transaction(function () use ($actor, $department, $reason, $request) {
            $department->update(['archived_at' => now()]);

            $this->audit->record($actor, 'department.archived', 'department', $department->id, [
                'name' => $department->name,
                'reason' => $reason,
                'outcome' => 'success',
            ], $request);

            return $department->fresh();
        });

        return [
            'ok' => true,
            'department' => $archived,
        ];
    }

    private function requireValidDestination(Department $source, mixed $rawTargetId): Department
    {
        if (! is_numeric($rawTargetId)) {
            throw ValidationException::withMessages([
                'target_department_id' => ['Select an Active destination department.'],
            ]);
        }

        $targetId = (int) $rawTargetId;
        if ($targetId === (int) $source->id) {
            throw ValidationException::withMessages([
                'target_department_id' => ['Destination department must differ from the department being archived.'],
            ]);
        }

        $dest = Department::find($targetId);
        if ($dest === null || $dest->isArchived()) {
            throw ValidationException::withMessages([
                'target_department_id' => ['Destination department must be Active.'],
            ]);
        }

        return $dest;
    }

    private function assertSiblingUnique(string $name, ?int $parentId, ?int $ignoreId = null): void
    {
        $normalized = mb_strtolower(trim($name));
        $query = Department::query();

        if ($parentId === null) {
            $query->whereNull('parent_id');
        } else {
            $query->where('parent_id', $parentId);
        }

        if ($ignoreId !== null) {
            $query->where('id', '!=', $ignoreId);
        }

        $conflict = $query->pluck('name')->contains(
            fn (string $existing) => mb_strtolower(trim($existing)) === $normalized
        );

        if ($conflict) {
            throw ValidationException::withMessages([
                'name' => ['A department with this name already exists under the selected parent.'],
            ]);
        }
    }

    private function allDescendantIds(Department $department): array
    {
        $ids = [];
        $queue = Department::where('parent_id', $department->id)->pluck('id')->all();

        while ($queue !== []) {
            $id = (int) array_shift($queue);
            $ids[] = $id;
            $childIds = Department::where('parent_id', $id)->pluck('id')->all();
            array_push($queue, ...$childIds);
        }

        return $ids;
    }

    private function activeAncestorIds(?int $departmentId): array
    {
        $ancestors = [];
        $seen = [];
        $currentId = $departmentId;

        while ($currentId !== null && ! in_array($currentId, $seen, true)) {
            $seen[] = $currentId;
            $dept = Department::find($currentId);
            if ($dept === null || $dept->isArchived()) {
                break;
            }
            $ancestors[] = (int) $dept->id;
            $currentId = $dept->parent_id ? (int) $dept->parent_id : null;
        }

        return $ancestors;
    }

    private function requireNonWhitespace(mixed $value, string $field, int $maxLength, string $message): string
    {
        if (! is_string($value) || trim($value) === '' || mb_strlen($value) > $maxLength) {
            throw ValidationException::withMessages([
                $field => [$message],
            ]);
        }

        return trim($value);
    }

    private function optionalNonWhitespace(mixed $value, string $field, int $maxLength): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        if (! is_string($value) || trim($value) === '' || mb_strlen($value) > $maxLength) {
            throw ValidationException::withMessages([
                $field => ["{$field} must contain 1 through {$maxLength} characters with at least one non-whitespace character."],
            ]);
        }

        return trim($value);
    }
}
