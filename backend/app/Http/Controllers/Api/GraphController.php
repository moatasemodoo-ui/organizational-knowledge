<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\GraphService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * GET /graph — the knowledge graph around one focus item (Module 8).
 *
 * Every node is authorized per-user inside GraphService; an
 * unauthorized or missing focus answers the same generic 404 as
 * everywhere else (no existence leak).
 */
class GraphController extends Controller
{
    public function __construct(private GraphService $graph)
    {
    }

    public function __invoke(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'focus_type' => ['required', 'in:note,file,document'],
            'focus_id' => ['required', 'integer'],
            'depth' => ['nullable', 'integer', 'in:1,2'],
        ]);

        $result = $this->graph->graph(
            $request->user(),
            (string) $validated['focus_type'],
            (int) $validated['focus_id'],
            (int) ($validated['depth'] ?? 1),
        );

        if ($result === null) {
            return response()->json(['code' => 'not_found', 'message' => 'Not available.'], 404);
        }

        return response()->json(['data' => $result]);
    }
}
