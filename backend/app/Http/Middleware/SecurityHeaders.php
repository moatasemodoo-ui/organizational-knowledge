<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Baseline hardening headers on every API response (audit 2026-11-21).
 * The API returns JSON only — it never serves HTML, frames, or assets —
 * so the policy can be strict: no sniffing, no framing, no referrer
 * leakage, and a content policy that allows nothing by default.
 */
class SecurityHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'DENY');
        $response->headers->set('Referrer-Policy', 'no-referrer');
        $response->headers->set('Content-Security-Policy', "default-src 'none'");
        // HSTS is only honoured by browsers over HTTPS; on plain-HTTP
        // local deployments the header is simply ignored.
        $response->headers->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');

        // Do not advertise the PHP version (the Docker image also sets
        // expose_php = Off; this covers non-Docker SAPIs).
        header_remove('X-Powered-By');
        $response->headers->remove('X-Powered-By');

        return $response;
    }
}
