<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\CreateAccountRequest;
use App\Http\Requests\UpdateAccountRequest;
use App\Http\Resources\UserResource;
use App\Models\ClearanceUpgradeRequest;
use App\Models\User;
use App\Services\AuditService;
use App\Services\AuthService;
use App\Services\AuthorizationService;
use App\Services\HandoverService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Admin-only account management: list, provision (returns the one-time
 * temporary password ONCE), issue a new temporary password, block,
 * unblock, edit roles/capabilities, revoke sessions, and approve
 * clearance upgrade requests. Every action goes through can().
 */
class AccountController extends Controller
{
    public function __construct(
        private AuthService $auth,
        private AuthorizationService $authz,
        private HandoverService $handover,
        private AuditService $audit,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'users.manage')) {
            return $this->forbidden();
        }

        $users = User::with(['capabilities', 'department'])
            ->orderBy('username')
            ->get();

        return response()->json(['data' => UserResource::collection($users)]);
    }

    public function store(CreateAccountRequest $request): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'users.create')) {
            return $this->forbidden();
        }

        $result = $this->auth->createAccount($request->user(), $request->validated(), $request);

        return response()->json([
            'user' => new UserResource($result['user']->load(['capabilities', 'department'])),
            // Shown once: the admin must deliver it to the registered
            // phone / the verified owner. It is never returned again.
            'temporary_password' => $result['temporary_password'],
        ], 201);
    }

    public function issueTempPassword(Request $request, User $account): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'users.issue_temp_password')) {
            return $this->forbidden();
        }

        $tempPassword = $this->auth->issueTempPassword($request->user(), $account, $request);

        return response()->json(['temporary_password' => $tempPassword]);
    }

    public function block(Request $request, User $account): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'users.block')) {
            return $this->forbidden();
        }

        if ($account->id === $request->user()->id) {
            return response()->json([
                'code' => 'cannot_block_self',
                'message' => 'You cannot block your own account.',
            ], 422);
        }

        // Handover guard (KH): an account cannot be disabled while its
        // owner still owns notes / files / documents / projects — hand
        // them over first (Module 5), then block.
        $ownedCount = $this->handover->ownedItemsCount($account);
        if ($ownedCount > 0) {
            return response()->json([
                'code' => 'owns_items',
                'message' => 'لا يمكن تعطيل هذا الحساب الآن: ما زال صاحبه يملك '.$ownedCount.' من العناصر. أكمل التسليم أولًا ثم عطّل الحساب.',
                'count' => $ownedCount,
            ], 409);
        }

        $this->auth->blockUser($request->user(), $account, $request);

        return response()->json(['data' => new UserResource($account->fresh()->load(['capabilities', 'department']))]);
    }

    public function unblock(Request $request, User $account): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'users.unblock')) {
            return $this->forbidden();
        }

        // Unblocking issues a new temporary password (valid 7 days) —
        // the admin delivers it to the verified owner only.
        $tempPassword = $this->auth->unblockUser($request->user(), $account, $request);

        return response()->json([
            'user' => new UserResource($account->fresh()->load(['capabilities', 'department'])),
            'temporary_password' => $tempPassword,
        ]);
    }

    public function update(UpdateAccountRequest $request, User $account): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'users.manage')) {
            return $this->forbidden();
        }

        $data = $request->validated();
        if ($account->id === $request->user()->id
            && isset($data['role'])
            && $data['role'] !== User::ROLE_ADMIN
        ) {
            return response()->json([
                'code' => 'cannot_demote_self',
                'message' => 'You cannot remove your own System Administrator role.',
            ], 422);
        }

        $updated = $this->auth->updateAccountAccess($request->user(), $account, $data, $request);

        return response()->json(['data' => new UserResource($updated)]);
    }

    public function sessions(Request $request, User $account): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'users.manage')) {
            return $this->forbidden();
        }

        $currentId = $request->user()->currentAccessToken()?->id;

        return response()->json(['data' => $this->auth->listSessions($account, $currentId)]);
    }

    public function revokeSession(Request $request, User $account, int $tokenId): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'users.manage')) {
            return $this->forbidden();
        }

        if (! $this->auth->revokeSession($request->user(), $account, $tokenId, $request)) {
            return response()->json(['code' => 'not_found', 'message' => 'Session not found.'], 404);
        }

        return response()->json(null, 204);
    }

    public function revokeAllSessions(Request $request, User $account): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'users.manage')) {
            return $this->forbidden();
        }

        $count = $this->auth->revokeAllSessions($request->user(), $account, $request);

        return response()->json(['revoked_count' => $count]);
    }

    public function clearanceRequests(Request $request): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'users.manage')) {
            return $this->forbidden();
        }

        $items = ClearanceUpgradeRequest::with(['successor', 'departingUser', 'requester', 'decidedBy'])
            ->orderByRaw("CASE WHEN status = 'pending' THEN 0 ELSE 1 END")
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (ClearanceUpgradeRequest $r) => [
                'id' => $r->id,
                'departing_user_id' => $r->departing_user_id,
                'departing_user_name' => $r->departingUser?->full_name,
                'successor_id' => $r->successor_id,
                'successor_name' => $r->successor?->full_name,
                'successor_username' => $r->successor?->username,
                'successor_current_clearance' => $r->successor?->clearance,
                'requested_by' => $r->requested_by,
                'requester_name' => $r->requester?->full_name,
                'item_type' => $r->item_type,
                'item_id' => $r->item_id,
                'item_title' => $r->item_title,
                'required_clearance' => $r->required_clearance,
                'status' => $r->status,
                'reason' => $r->reason,
                'decided_by_name' => $r->decidedBy?->full_name,
                'decided_at' => $r->decided_at?->toISOString(),
                'created_at' => $r->created_at?->toISOString(),
            ])
            ->values();

        return response()->json(['data' => $items]);
    }

    public function approveClearanceRequest(Request $request, ClearanceUpgradeRequest $clearanceRequest): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'users.manage')) {
            return $this->forbidden();
        }

        if ($clearanceRequest->status !== ClearanceUpgradeRequest::STATUS_PENDING) {
            return response()->json([
                'code' => 'already_decided',
                'message' => 'This clearance request has already been decided.',
            ], 422);
        }

        $successor = $clearanceRequest->successor;
        $prev = $successor->clearance;
        $target = $clearanceRequest->required_clearance;
        if ($successor->clearanceRank() < (User::CLEARANCE_RANK[$target] ?? 0)) {
            $successor->update(['clearance' => $target]);
        }

        $clearanceRequest->update([
            'status' => ClearanceUpgradeRequest::STATUS_APPROVED,
            'decided_by' => $request->user()->id,
            'decided_at' => now(),
        ]);

        $this->audit->record($request->user(), 'user.clearance_upgraded', 'user', $successor->id, [
            'request_id' => $clearanceRequest->id,
            'previous_clearance' => $prev,
            'new_clearance' => $successor->fresh()->clearance,
            'item_type' => $clearanceRequest->item_type,
            'item_id' => $clearanceRequest->item_id,
        ], $request);

        return response()->json(['data' => ['id' => $clearanceRequest->id, 'status' => $clearanceRequest->status]]);
    }

    public function rejectClearanceRequest(Request $request, ClearanceUpgradeRequest $clearanceRequest): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'users.manage')) {
            return $this->forbidden();
        }

        if ($clearanceRequest->status !== ClearanceUpgradeRequest::STATUS_PENDING) {
            return response()->json([
                'code' => 'already_decided',
                'message' => 'This clearance request has already been decided.',
            ], 422);
        }

        $clearanceRequest->update([
            'status' => ClearanceUpgradeRequest::STATUS_REJECTED,
            'decided_by' => $request->user()->id,
            'decided_at' => now(),
        ]);

        $this->audit->record($request->user(), 'handover.clearance_upgrade_rejected', 'user', $clearanceRequest->successor_id, [
            'request_id' => $clearanceRequest->id,
            'item_type' => $clearanceRequest->item_type,
            'item_id' => $clearanceRequest->item_id,
        ], $request);

        return response()->json(['data' => ['id' => $clearanceRequest->id, 'status' => $clearanceRequest->status]]);
    }

    private function forbidden(): JsonResponse
    {
        return response()->json([
            'code' => 'forbidden',
            'message' => 'You are not allowed to do this.',
        ], 403);
    }
}
