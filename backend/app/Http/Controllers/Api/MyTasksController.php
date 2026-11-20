<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Document;
use App\Models\HandoverTransfer;
use App\Services\ReviewService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * "مهامي" — My Tasks (DL-07). One call, three sections:
 *  (a) review_queue — documents in my department queue that I am
 *      eligible for (unclaimed, or claimed by me), with days waiting;
 *  (b) handovers_received — items transferred to me, recent first;
 *  (c) my_rejected — my documents that came back as drafts with the
 *      reviewer's written reason.
 */
class MyTasksController extends Controller
{
    public function __construct(private ReviewService $reviews)
    {
    }

    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();

        $reviewQueue = $this->reviews->queueFor($user)->map(fn (Document $doc) => [
            'document_id' => $doc->id,
            'title' => $doc->title,
            'department_id' => $doc->department_id,
            'department_name' => $doc->department?->name,
            'confidentiality_level' => $doc->confidentiality_level,
            'author_id' => $doc->author_id,
            'author_name' => $doc->author?->full_name,
            'version_number' => $doc->version_number,
            'submitted_at' => $doc->submitted_at?->toISOString(),
            'days_waiting' => $doc->daysWaiting(),
            'claimed_by_me' => $doc->claimed_by !== null,
        ])->values();

        $handoversReceived = HandoverTransfer::with('fromUser')
            ->where('to_user_id', $user->id)
            ->orderByDesc('id')
            ->limit(50)
            ->get()
            ->map(fn (HandoverTransfer $transfer) => [
                'id' => $transfer->id,
                'item_type' => $transfer->item_type,
                'item_id' => $transfer->item_id,
                'item_title' => $transfer->item_title,
                'from_user_id' => $transfer->from_user_id,
                'from_user_name' => $transfer->fromUser?->full_name,
                'created_at' => $transfer->created_at?->toISOString(),
            ]);

        $myRejected = Document::with('decider')
            ->where('author_id', $user->id)
            ->where('status', Document::STATUS_DRAFT)
            ->whereNotNull('rejection_reason')
            ->orderByDesc('decided_at')
            ->get()
            ->map(fn (Document $doc) => [
                'document_id' => $doc->id,
                'title' => $doc->title,
                'department_id' => $doc->department_id,
                'version_number' => $doc->version_number,
                'rejection_reason' => $doc->rejection_reason,
                'decided_by' => $doc->decided_by,
                'decided_by_name' => $doc->decider?->full_name,
                'decided_at' => $doc->decided_at?->toISOString(),
            ]);

        return response()->json(['data' => [
            'review_queue' => $reviewQueue,
            'handovers_received' => $handoversReceived,
            'my_rejected' => $myRejected,
        ]]);
    }
}
