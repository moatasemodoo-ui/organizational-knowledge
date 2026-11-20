<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AuthorizationService;
use App\Services\SearchService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * GET /search — unified authorized search (Module 4).
 *
 * Authorization is enforced inside SearchService on every query
 * (department scope + clearance, server-side); this controller only
 * validates the shape of the request.
 */
class SearchController extends Controller
{
    public function __construct(
        private SearchService $search,
        private AuthorizationService $authz,
    ) {
    }

    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $this->authz->can($user, 'search.use')) {
            return response()->json(['code' => 'forbidden', 'message' => 'Not allowed.'], 403);
        }

        $validated = $request->validate([
            'q' => ['nullable', 'string', 'max:500'],
            'type' => ['nullable', 'in:note,file,document'],
            'department_id' => ['nullable', 'integer'],
            'project_id' => ['nullable', 'integer'],
            'tag' => ['nullable', 'string', 'max:100'],
            'author_id' => ['nullable', 'integer'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $result = $this->search->search($user, $validated);

        return response()->json([
            'data' => $result['data'],
            'total' => $result['total'],
            'page' => $result['page'],
            'per_page' => $result['per_page'],
            'degraded' => $result['degraded'],
        ]);
    }
}
