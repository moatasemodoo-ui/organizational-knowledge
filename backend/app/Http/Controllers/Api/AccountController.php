<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\CreateAccountRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\AuthService;
use App\Services\AuthorizationService;
use App\Services\HandoverService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Admin-only account management: list, provision (returns the one-time
 * temporary password ONCE), issue a new temporary password, block,
 * unblock. Every action goes through the central can() check.
 */
class AccountController extends Controller
{
    public function __construct(
        private AuthService $auth,
        private AuthorizationService $authz,
        private HandoverService $handover,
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

    private function forbidden(): JsonResponse
    {
        return response()->json([
            'code' => 'forbidden',
            'message' => 'You are not allowed to do this.',
        ], 403);
    }
}
