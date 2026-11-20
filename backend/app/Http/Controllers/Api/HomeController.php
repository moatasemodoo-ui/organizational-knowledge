<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Document;
use App\Models\Note;
use App\Models\User;
use App\Services\AuthorizationService;
use App\Services\NotificationService;
use App\Services\ReviewService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Home (Step 0): the landing aggregate — the six user journeys as
 * entry points (each flagged visible only when the caller may use
 * it), my recent notes, and the counts that need my attention
 * (review queue, unread notifications, my rejected documents).
 */
class HomeController extends Controller
{
    public function __construct(
        private AuthorizationService $authz,
        private ReviewService $reviews,
        private NotificationService $notifications,
    ) {
    }

    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();

        $journeys = [
            ['key' => 'write_note', 'path' => '/notes/new', 'visible' => $this->authz->can($user, 'notes.create')],
            ['key' => 'files_archive', 'path' => '/files', 'visible' => $this->authz->can($user, 'files.read')],
            ['key' => 'search', 'path' => '/search', 'visible' => $this->authz->can($user, 'search.use')],
            ['key' => 'review', 'path' => '/review', 'visible' => $this->authz->can($user, 'documents.review')],
            ['key' => 'my_tasks', 'path' => '/my-tasks', 'visible' => true],
            ['key' => 'handover', 'path' => '/handover', 'visible' => $this->authz->can($user, 'handover.manage')],
            ['key' => 'overview', 'path' => '/overview', 'visible' => $this->authz->can($user, 'overview.view')],
        ];

        $levels = array_keys(array_filter(
            User::CLEARANCE_RANK,
            fn (int $rank) => $rank <= $user->clearanceRank(),
        ));

        $recentNotes = Note::with('department')
            ->whereIn('department_id', $this->authz->accessibleDepartmentIds($user))
            ->whereIn('confidentiality_level', $levels)
            ->whereNull('trashed_at')
            ->orderByDesc('updated_at')
            ->limit(5)
            ->get()
            ->map(fn (Note $note) => [
                'id' => $note->id,
                'title' => $note->title,
                'department_id' => $note->department_id,
                'department_name' => $note->department?->name,
                'confidentiality_level' => $note->confidentiality_level,
                'updated_at' => $note->updated_at?->toISOString(),
            ]);

        return response()->json(['data' => [
            'user_name' => $user->full_name,
            'journeys' => $journeys,
            'recent_notes' => $recentNotes,
            'counts' => [
                'review_queue' => $this->reviews->queueFor($user)->count(),
                'unread_notifications' => $this->notifications->unreadCount($user),
                'my_rejected' => Document::where('author_id', $user->id)
                    ->where('status', Document::STATUS_DRAFT)
                    ->whereNotNull('rejection_reason')
                    ->count(),
            ],
        ]]);
    }
}
