<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Department;
use App\Models\Document;
use App\Models\HandoverTransfer;
use App\Models\Note;
use App\Models\Project;
use App\Models\StoredFile;
use App\Models\Tag;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * The manager Overview (Module 10, RP-01..RP-04): ONE page, SIX cards,
 * aggregates only — never confidential content.
 *
 * Scope rule: every number is computed ONLY over the departments the
 * caller can access (AuthorizationService::accessibleDepartmentIds —
 * the same scope as search); a System Administrator sees all
 * departments. Within the lists, an item's TITLE is shown only when
 * the caller may actually view that item through the central can();
 * otherwise the row still counts, but its title is null (hidden). This
 * matters when a manager's department scope includes a sub-department
 * whose confidential items sit above the manager's own clearance.
 */
class OverviewService
{
    public function __construct(
        private AuthorizationService $authz,
        private HandoverService $handovers,
    ) {
    }

    /** @return array<int, int> Department ids the overview covers for this caller. */
    public function scopeDepartmentIds(User $user): array
    {
        if ($user->isAdmin()) {
            return Department::query()->pluck('id')->map(fn ($id) => (int) $id)->all();
        }

        return $this->authz->accessibleDepartmentIds($user);
    }

    public function forUser(User $user): array
    {
        $scope = $this->scopeDepartmentIds($user);

        return [
            'content_by_department' => $this->contentByDepartment($scope),
            'documents_in_review' => $this->documentsInReview($user, $scope),
            'ongoing_handovers' => $this->ongoingHandovers($scope),
            'most_active_tags_projects' => $this->mostActiveTagsProjects($scope),
            'most_active_users' => $this->mostActiveUsers($scope),
            'files_archived_this_month' => $this->filesArchivedThisMonth($user, $scope),
        ];
    }

    /** Card 1 — content counts per department (notes / files / documents). */
    private function contentByDepartment(array $scope): array
    {
        $departments = Department::whereIn('id', $scope)->orderBy('name')->get();

        $notes = Note::whereIn('department_id', $scope)->whereNull('trashed_at')
            ->selectRaw('department_id, COUNT(*) as c')->groupBy('department_id')->pluck('c', 'department_id');
        $files = StoredFile::whereIn('department_id', $scope)
            ->whereNotIn('state', [StoredFile::STATE_TRASHED, StoredFile::STATE_PURGED])
            ->selectRaw('department_id, COUNT(*) as c')->groupBy('department_id')->pluck('c', 'department_id');
        $documents = Document::whereIn('department_id', $scope)
            ->selectRaw('department_id, COUNT(*) as c')->groupBy('department_id')->pluck('c', 'department_id');

        return $departments->map(fn (Department $dept) => [
            'department_id' => $dept->id,
            'department_name' => $dept->name,
            'notes' => (int) ($notes[$dept->id] ?? 0),
            'files' => (int) ($files[$dept->id] ?? 0),
            'documents' => (int) ($documents[$dept->id] ?? 0),
            'total' => (int) ($notes[$dept->id] ?? 0) + (int) ($files[$dept->id] ?? 0) + (int) ($documents[$dept->id] ?? 0),
        ])->values()->all();
    }

    /** Card 2 — documents waiting in review, oldest first, with days waiting. */
    private function documentsInReview(User $user, array $scope): array
    {
        $docs = Document::with(['department', 'author'])
            ->where('status', Document::STATUS_IN_REVIEW)
            ->whereIn('department_id', $scope)
            ->orderBy('submitted_at')
            ->get();

        return [
            'count' => $docs->count(),
            'items' => $docs->map(function (Document $doc) use ($user) {
                $visible = $this->authz->can($user, 'documents.read', $doc);

                return [
                    'id' => $doc->id,
                    'title' => $visible ? $doc->title : null,
                    'title_hidden' => ! $visible,
                    'department_id' => $doc->department_id,
                    'department_name' => $doc->department?->name,
                    'author_name' => $doc->author?->full_name,
                    'confidentiality_level' => $doc->confidentiality_level,
                    'submitted_at' => $doc->submitted_at?->toISOString(),
                    'days_waiting' => $doc->daysWaiting(),
                ];
            })->values()->all(),
        ];
    }

    /**
     * Card 3 — ongoing handovers. A handover is "ongoing" for a
     * departing user when at least one item was transferred from them
     * but they STILL own items (the blocked remainder a manager must
     * resolve). Plus the raw activity: transfers in the last 30 days.
     */
    private function ongoingHandovers(array $scope): array
    {
        $transfersLast30 = HandoverTransfer::where('created_at', '>=', now()->subDays(30))
            ->whereHas('fromUser', fn ($q) => $q->whereIn('department_id', $scope))
            ->count();

        $departingIds = HandoverTransfer::whereHas('fromUser', fn ($q) => $q->whereIn('department_id', $scope))
            ->distinct()
            ->pluck('from_user_id');

        $items = [];
        foreach (User::whereIn('id', $departingIds)->with('department')->get() as $departing) {
            $remaining = $this->handovers->ownedItemsCount($departing);
            if ($remaining === 0) {
                continue;
            }

            $transfers = HandoverTransfer::where('from_user_id', $departing->id);
            $items[] = [
                'user_id' => $departing->id,
                'user_name' => $departing->full_name,
                'department_name' => $departing->department?->name,
                'transferred_items' => (clone $transfers)->count(),
                'remaining_items' => $remaining,
                'last_transfer_at' => (clone $transfers)->max('created_at'),
            ];
        }

        usort($items, fn ($a, $b) => strcmp((string) $b['last_transfer_at'], (string) $a['last_transfer_at']));

        return [
            'transfers_last_30_days' => $transfersLast30,
            'count' => count($items),
            'items' => $items,
        ];
    }

    /** Card 4 — top 5 tags and top 5 projects by content count. */
    private function mostActiveTagsProjects(array $scope): array
    {
        $tagRows = DB::table('note_tag')
            ->join('notes', 'notes.id', '=', 'note_tag.note_id')
            ->whereIn('notes.department_id', $scope)
            ->whereNull('notes.trashed_at')
            ->selectRaw('note_tag.tag_id, COUNT(*) as c')
            ->groupBy('note_tag.tag_id')
            ->orderByDesc('c')
            ->limit(5)
            ->get();
        $tagNames = Tag::whereIn('id', $tagRows->pluck('tag_id'))->pluck('name', 'id');

        $tags = $tagRows->map(fn ($row) => [
            'id' => (int) $row->tag_id,
            'name' => $tagNames[$row->tag_id] ?? '',
            'count' => (int) $row->c,
        ])->values()->all();

        $projects = Project::whereIn('department_id', $scope)->get()->map(function (Project $project) {
            $count = Note::where('project_id', $project->id)->whereNull('trashed_at')->count()
                + StoredFile::where('project_id', $project->id)
                    ->whereNotIn('state', [StoredFile::STATE_TRASHED, StoredFile::STATE_PURGED])->count()
                + Document::where('project_id', $project->id)->count();

            return ['id' => $project->id, 'name' => $project->name, 'count' => $count];
        })->sortByDesc('count')->take(5)->values()->all();

        return ['tags' => $tags, 'projects' => $projects];
    }

    /** Card 5 — most active users this month, NAMES ONLY (+ their action counts). */
    private function mostActiveUsers(array $scope): array
    {
        $rows = AuditLog::where('audit_logs.created_at', '>=', now()->startOfMonth())
            ->whereNotNull('audit_logs.actor_id')
            ->join('users', 'users.id', '=', 'audit_logs.actor_id')
            ->whereIn('users.department_id', $scope)
            ->selectRaw('audit_logs.actor_id, users.full_name, COUNT(*) as c')
            ->groupBy('audit_logs.actor_id', 'users.full_name')
            ->orderByDesc('c')
            ->limit(5)
            ->get();

        return $rows->map(fn ($row) => [
            'user_id' => (int) $row->actor_id,
            'full_name' => $row->full_name,
            'actions' => (int) $row->c,
        ])->values()->all();
    }

    /** Card 6 — files archived this month: count + list. */
    private function filesArchivedThisMonth(User $user, array $scope): array
    {
        $files = StoredFile::with('department')
            ->where('state', StoredFile::STATE_ARCHIVED)
            ->where('archived_at', '>=', now()->startOfMonth())
            ->whereIn('department_id', $scope)
            ->orderByDesc('archived_at')
            ->get();

        return [
            'count' => $files->count(),
            'items' => $files->map(function (StoredFile $file) use ($user) {
                $visible = $this->authz->can($user, 'files.read', $file);

                return [
                    'id' => $file->id,
                    'name' => $visible ? $file->original_name : null,
                    'name_hidden' => ! $visible,
                    'department_id' => $file->department_id,
                    'department_name' => $file->department?->name,
                    'archived_at' => $file->archived_at?->toISOString(),
                ];
            })->values()->all(),
        ];
    }
}
