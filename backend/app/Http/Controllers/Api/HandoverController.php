<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\HandoverRequest;
use App\Models\ClearanceUpgradeRequest;
use App\Models\HandoverTransfer;
use App\Models\User;
use App\Services\AuthorizationService;
use App\Services\HandoverService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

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
            'clearance_requests' => ClearanceUpgradeRequest::with(['successor', 'decidedBy'])
                ->where('departing_user_id', $user->id)
                ->orderByDesc('created_at')
                ->get()
                ->map(fn (ClearanceUpgradeRequest $r) => [
                    'id' => $r->id,
                    'successor_id' => $r->successor_id,
                    'successor_name' => $r->successor?->full_name,
                    'item_type' => $r->item_type,
                    'item_id' => $r->item_id,
                    'item_title' => $r->item_title,
                    'required_clearance' => $r->required_clearance,
                    'status' => $r->status,
                    'reason' => $r->reason,
                    'decided_at' => $r->decided_at?->toISOString(),
                    'created_at' => $r->created_at?->toISOString(),
                ])
                ->values(),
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

    /** KH-03.4(b): request a confidentiality clearance upgrade for a successor. */
    public function requestClearanceUpgrade(Request $request): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'handover.manage')) {
            return $this->forbidden();
        }

        $data = $request->validate([
            'from_user_id' => ['required', 'integer', 'exists:users,id'],
            'successor_id' => ['required', 'integer', 'exists:users,id'],
            'item_type' => ['required', Rule::in([
                HandoverTransfer::TYPE_NOTE,
                HandoverTransfer::TYPE_FILE,
                HandoverTransfer::TYPE_DOCUMENT,
                HandoverTransfer::TYPE_PROJECT,
            ])],
            'item_id' => ['required', 'integer'],
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        $upgrade = $this->handover->requestClearanceUpgrade($request->user(), $data, $request);

        return response()->json([
            'data' => [
                'id' => $upgrade->id,
                'successor_id' => $upgrade->successor_id,
                'successor_name' => $upgrade->successor?->full_name,
                'item_type' => $upgrade->item_type,
                'item_id' => $upgrade->item_id,
                'item_title' => $upgrade->item_title,
                'required_clearance' => $upgrade->required_clearance,
                'status' => $upgrade->status,
                'reason' => $upgrade->reason,
                'created_at' => $upgrade->created_at?->toISOString(),
            ],
        ], 201);
    }

    /** KH-03.4(c) & KH-03.5: keep blocked items temporarily with the manager. */
    public function keepTemporarily(Request $request): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'handover.manage')) {
            return $this->forbidden();
        }

        $data = $request->validate([
            'from_user_id' => ['required', 'integer', 'exists:users,id'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.item_type' => ['required', Rule::in([
                HandoverTransfer::TYPE_NOTE,
                HandoverTransfer::TYPE_FILE,
                HandoverTransfer::TYPE_DOCUMENT,
                HandoverTransfer::TYPE_PROJECT,
            ])],
            'items.*.item_id' => ['required', 'integer'],
        ]);

        $departing = User::findOrFail((int) $data['from_user_id']);
        $result = $this->handover->keepTemporarily($request->user(), $departing, $data['items'], $request);

        return response()->json(['data' => $result]);
    }

    /** KH-03.5: list blocked items currently in the manager's temporary custody. */
    public function temporaryCustody(Request $request): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'handover.manage')) {
            return $this->forbidden();
        }

        return response()->json(['data' => $this->handover->temporaryCustodyFor($request->user())]);
    }

    private function forbidden(): JsonResponse
    {
        return response()->json([
            'code' => 'forbidden',
            'message' => 'You are not allowed to do this.',
        ], 403);
    }
}
