<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AuditService;
use App\Services\AuthorizationService;
use App\Services\BackupService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use RuntimeException;

/**
 * Backups — the 5th settings section (Module 11, SC-05). System
 * Administrator only. Every action is audited. Restore demands an
 * explicit {confirm: true}: it replaces the current data (a
 * pre-restore backup of the current state is taken first).
 */
class BackupController extends Controller
{
    public function __construct(
        private AuthorizationService $authz,
        private BackupService $backups,
        private AuditService $audit,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'settings.manage')) {
            return $this->forbidden();
        }

        return response()->json(['data' => $this->backups->list()]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'settings.manage')) {
            return $this->forbidden();
        }

        $info = $this->backups->create($user);
        $this->audit->record($user, 'backup.created', 'backup', null, [
            'name' => $info['name'],
            'size' => $info['size'],
            'db_method' => $info['manifest']['db_method'] ?? null,
        ], $request);

        return response()->json(['data' => $info], 201);
    }

    public function restore(Request $request, string $name): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'settings.manage')) {
            return $this->forbidden();
        }

        if ($request->input('confirm') !== true) {
            return response()->json([
                'code' => 'confirmation_required',
                'message' => 'الاستعادة تستبدل البيانات الحالية. أكّد العملية بإرسال confirm: true.',
            ], 422);
        }

        try {
            $result = $this->backups->restore($name, $user);
        } catch (RuntimeException $e) {
            return response()->json([
                'code' => 'restore_failed',
                'message' => $e->getMessage(),
            ], 422);
        }

        $this->audit->record($user, 'backup.restored', 'backup', null, [
            'name' => $name,
            'pre_restore_backup' => $result['pre_restore_backup'],
            'db_method' => $result['db_method'],
        ], $request);

        return response()->json(['data' => $result]);
    }

    public function destroy(Request $request, string $name): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'settings.manage')) {
            return $this->forbidden();
        }

        try {
            $this->backups->delete($name);
        } catch (RuntimeException $e) {
            return response()->json([
                'code' => 'not_found',
                'message' => $e->getMessage(),
            ], 404);
        }

        $this->audit->record($user, 'backup.deleted', 'backup', null, [
            'name' => $name,
        ], $request);

        return response()->json(['data' => ['deleted' => true, 'name' => $name]]);
    }

    private function forbidden(): JsonResponse
    {
        return response()->json([
            'code' => 'forbidden',
            'message' => 'You are not allowed to do this.',
        ], 403);
    }
}
