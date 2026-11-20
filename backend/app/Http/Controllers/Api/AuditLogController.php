<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\AuditLogResource;
use App\Models\AuditLog;
use App\Services\AuthorizationService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Audit log viewer (Module 7, AL-01..AL-05). System Administrator +
 * Knowledge Manager only. The log holds CHANGE-events only — reads and
 * ordinary searches are never logged, and viewing the log itself is
 * not logged either (it is a read).
 *
 * Export is CSV (AL-04) with the same filters as the list.
 */
class AuditLogController extends Controller
{
    public function __construct(private AuthorizationService $authz)
    {
    }

    public function index(Request $request): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'audit.view')) {
            return $this->forbidden();
        }

        $logs = $this->filtered($request)
            ->with('actor')
            ->orderByDesc('id')
            ->paginate(25);

        return response()->json([
            'data' => AuditLogResource::collection($logs->items()),
            'meta' => [
                'current_page' => $logs->currentPage(),
                'last_page' => $logs->lastPage(),
                'per_page' => $logs->perPage(),
                'total' => $logs->total(),
            ],
        ]);
    }

    public function export(Request $request): StreamedResponse|JsonResponse
    {
        if (! $this->authz->can($request->user(), 'audit.view')) {
            return $this->forbidden();
        }

        $query = $this->filtered($request)->with('actor')->orderByDesc('id');

        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');
            // UTF-8 BOM so spreadsheet apps read the Arabic names right.
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['id', 'created_at', 'actor_id', 'actor_name', 'action', 'item_type', 'item_id', 'item_title', 'ip_address']);

            $query->chunk(500, function ($rows) use ($out) {
                foreach ($rows as $row) {
                    $details = $row->details ?? [];
                    fputcsv($out, [
                        $row->id,
                        $row->created_at?->toISOString(),
                        $row->actor_id,
                        $row->actor?->full_name,
                        $row->action,
                        $row->item_type,
                        $row->item_id,
                        $details['title'] ?? $details['name'] ?? '',
                        $row->ip_address,
                    ]);
                }
            });

            fclose($out);
        }, 'audit-logs.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function filtered(Request $request): Builder
    {
        return AuditLog::query()
            ->when($request->filled('actor_id'), fn ($q) => $q->where('actor_id', $request->integer('actor_id')))
            ->when($request->filled('action'), fn ($q) => $q->where('action', $request->string('action')->toString()))
            ->when($request->filled('item_type'), fn ($q) => $q->where('item_type', $request->string('item_type')->toString()))
            ->when($request->filled('item_id'), fn ($q) => $q->where('item_id', $request->integer('item_id')))
            ->when($request->filled('from'), fn ($q) => $q->where('created_at', '>=', $request->date('from')->startOfDay()))
            ->when($request->filled('to'), fn ($q) => $q->where('created_at', '<=', $request->date('to')->endOfDay()));
    }

    private function forbidden(): JsonResponse
    {
        return response()->json([
            'code' => 'forbidden',
            'message' => 'You are not allowed to do this.',
        ], 403);
    }
}
