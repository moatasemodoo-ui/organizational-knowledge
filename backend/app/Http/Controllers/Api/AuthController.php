<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Requests\ChangePasswordRequest;
use App\Http\Requests\SubmitResetRequest;
use App\Http\Resources\UserResource;
use App\Services\AuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Login / logout / me / change-password / public reset requests.
 * All error answers use the same {code, message} shape; a failed login
 * never says whether the username exists or which field was wrong.
 */
class AuthController extends Controller
{
    public function __construct(private AuthService $auth)
    {
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $result = $this->auth->login(
            $request->string('username')->toString(),
            $request->string('password')->toString(),
            $request,
        );

        if (isset($result['error'])) {
            $body = ['code' => $result['code'], 'message' => $this->messageFor($result['code'])];
            if (isset($result['locked_until'])) {
                $body['locked_until'] = $result['locked_until'];
            }

            return response()->json($body, $result['status']);
        }

        return response()->json([
            'token' => $result['token'],
            'user' => new UserResource($result['user']->load(['capabilities', 'department'])),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json(null, 204);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json(
            new UserResource($request->user()->load(['capabilities', 'department']))
        );
    }

    public function changePassword(ChangePasswordRequest $request): JsonResponse
    {
        $changed = $this->auth->changePassword(
            $request->user(),
            $request->string('current_password')->toString(),
            $request->string('new_password')->toString(),
            $request,
        );

        if (! $changed) {
            return response()->json([
                'code' => 'invalid_current_password',
                'message' => 'The current password is incorrect.',
            ], 422);
        }

        return response()->json(null, 204);
    }

    /**
     * Public reset request. Always 202 with the same generic message —
     * whether the username exists, whether the data matched, whether the
     * account is blocked: the caller can never tell.
     */
    public function submitResetRequest(SubmitResetRequest $request): JsonResponse
    {
        $result = $this->auth->submitResetRequest($request->validated(), $request);

        return response()->json([
            'code' => 'reset_request_received',
            'message' => 'Your request has been received. If the details match an account, the administrator will contact you.',
        ], $result['status']);
    }

    private function messageFor(string $code): string
    {
        return match ($code) {
            'invalid_credentials' => 'The username or password is incorrect.',
            'account_locked' => 'The account is temporarily locked after too many failed login attempts. Try again later.',
            'account_disabled' => 'This account is disabled. Contact the administrator.',
            'account_archived' => 'This account is archived. Contact the administrator.',
            'temp_password_expired' => 'The temporary password has expired. Contact the administrator for a new one.',
            default => 'Authentication failed.',
        };
    }
}
