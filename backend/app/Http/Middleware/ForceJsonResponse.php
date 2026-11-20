<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The API speaks JSON only. Forcing the Accept header here means every
 * /api request is treated as a JSON request downstream — so the auth
 * middleware answers 401 JSON instead of redirecting to a `login`
 * route that does not exist in this API-only app, and validation
 * errors come back as JSON too.
 */
class ForceJsonResponse
{
    public function handle(Request $request, Closure $next): Response
    {
        $request->headers->set('Accept', 'application/json');

        return $next($request);
    }
}
