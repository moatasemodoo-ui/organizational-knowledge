<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\NotificationResource;
use App\Models\Notification;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * In-system notifications (Module 9, minimal for Phase 3): my list,
 * mark one read, mark all read. A notification belongs to exactly one
 * user — anyone else's is a generic 404.
 */
class NotificationController extends Controller
{
    public function __construct(private NotificationService $notifications)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'data' => NotificationResource::collection($this->notifications->forUser($user)),
            'unread_count' => $this->notifications->unreadCount($user),
        ]);
    }

    public function read(Request $request, Notification $notification): JsonResponse
    {
        $user = $request->user();
        if ((int) $notification->user_id !== (int) $user->id) {
            return response()->json(['code' => 'not_found', 'message' => 'Not available.'], 404);
        }

        $this->notifications->markRead($user, $notification);

        return response()->json(['data' => new NotificationResource($notification->fresh())]);
    }

    public function readAll(Request $request): JsonResponse
    {
        $this->notifications->markAllRead($request->user());

        return response()->json(['data' => ['unread_count' => 0]]);
    }
}
