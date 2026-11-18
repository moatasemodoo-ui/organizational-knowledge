<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

/**
 * Health check only — used by Docker healthchecks, the nginx proxy,
 * and the Postman collection. It proves the API boots and answers.
 * It never exposes versions, configuration, or any user data.
 */
class HealthController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json(['status' => 'ok']);
    }
}
