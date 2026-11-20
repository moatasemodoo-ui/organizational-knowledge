<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\HandoverRequest;
use App\Models\User;
use App\Services\AuthorizationService;
use App\Services\HandoverService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Handover (Module 5) — Knowledge Manager / Admin only
 * (can 'handover.manage'). Items list, successor suggestions, a
 * dry-run preview (green = will transfer, red = blocked with the
 * reason), and the execute step. Blocked reasons appear ONLY here:
 * recipients never see blocked items anywhere.
 */
class HandoverController extends Controller
{
    public function __construct(
        private AuthorizationService $authz,
        private HandoverService $handover,
    ) {
    }

    /**
     * Minimal user directory for the handover screen (the full account
     * list is Admin-only): just enough to pick a departing user and a
     * successor — id, name, username, role, clearance, department.
     */
    public function directory(Request $request): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'handover.manage')) {
            return $this->forbidden();
        }

        $users = User::with('department')
            ->where('status', User::STATUS_ACTIVE)
            ->orderBy('full_name')
            ->get()
            ->map(fn (User $u) => [
                'id' => $u->id,
                'username' => $u->username,
                'full_name' => $u->full_name,
                'role' => $u->role,
                'clearance' => $u->clearance,
                'department_id' => $u->department_id,
                'department_name' => $u->department?->name,
            ]);

        return response()->json(['data' => $users]);
    }

    /** Everything the departing user owns, in one list. */
    public function items(Request $request, User $user): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'handover.manage')) {
            return $this->forbidden();
        }

        return response()->json(['data' => [
            'user' => [
                'id' => $user->id,
                'username' => $user->username,
                'full_name' => $user->full_name,
                'department_id' => $user->department_id,
            ],
            'items' => $this->handover->itemsFor($user),
        ]]);
    }

    /** Ranked successor candidates for the departing user. */
    public function suggest(Request $request, User $user): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'handover.manage')) {
            return $this->forbidden();
        }

        return response()->json(['data' => $this->handover->suggest($user)]);
    }

    /** Dry-run: the same plan execute would apply, changing nothing. */
    public function preview(HandoverRequest $request): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'handover.manage')) {
            return $this->forbidden();
        }

        $data = $request->validated();
        $departing = User::findOrFail($data['from_user_id']);

        return response()->json(['data' => $this->handover->plan(
            $departing,
            (int) $data['successor_id'],
            $data['overrides'] ?? [],
        )]);
    }

    /** Execute the transfers (per-item rule enforced in the service). */
    public function execute(HandoverRequest $request): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'handover.manage')) {
            return $this->forbidden();
        }

        $data = $request->validated();
        $departing = User::findOrFail($data['from_user_id']);

        $plan = $this->handover->execute(
            $request->user(),
            $departing,
            (int) $data['successor_id'],
            $data['overrides'] ?? [],
            $request,
        );

        return response()->json(['data' => $plan]);
    }

    private function forbidden(): JsonResponse
    {
        return response()->json([
            'code' => 'forbidden',
            'message' => 'You are not allowed to do this.',
        ], 403);
    }
}
