<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PasswordResetRequest;
use App\Services\AuthService;
use App\Services\AuthorizationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Admin-only review of pending password-reset requests. Approving issues
 * a one-time temporary password for that user (returned once, to the
 * admin — never to the requester). The requester only ever sees the
 * generic 202 from the public endpoint.
 */
class ResetRequestController extends Controller
{
    public function __construct(
        private AuthService $auth,
        private AuthorizationService $authz,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'reset_requests.manage')) {
            return $this->forbidden();
        }

        $requests = PasswordResetRequest::with(['user', 'resolver'])
            ->where('status', PasswordResetRequest::STATUS_PENDING)
            ->orderBy('created_at')
            ->get()
            ->map(fn (PasswordResetRequest $r) => [
                'id' => $r->id,
                'username' => $r->username,
                'full_name' => $r->full_name,
                'phone' => $r->phone,
                'status' => $r->status,
                'user_id' => $r->user_id,
                'created_at' => $r->created_at->toISOString(),
            ]);

        return response()->json(['data' => $requests]);
    }

    public function approve(Request $request, PasswordResetRequest $resetRequest): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'reset_requests.manage')) {
            return $this->forbidden();
        }

        if ($resetRequest->status !== PasswordResetRequest::STATUS_PENDING) {
            return response()->json([
                'code' => 'not_pending',
                'message' => 'This request has already been handled.',
            ], 422);
        }

        $tempPassword = $this->auth->approveResetRequest($request->user(), $resetRequest, $request);

        return response()->json(['temporary_password' => $tempPassword]);
    }

    public function reject(Request $request, PasswordResetRequest $resetRequest): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'reset_requests.manage')) {
            return $this->forbidden();
        }

        if ($resetRequest->status !== PasswordResetRequest::STATUS_PENDING) {
            return response()->json([
                'code' => 'not_pending',
                'message' => 'This request has already been handled.',
            ], 422);
        }

        $this->auth->rejectResetRequest($request->user(), $resetRequest, $request);

        return response()->json(['data' => ['id' => $resetRequest->id, 'status' => 'rejected']]);
    }

    private function forbidden(): JsonResponse
    {
        return response()->json([
            'code' => 'forbidden',
            'message' => 'You are not allowed to do this.',
        ], 403);
    }
}
