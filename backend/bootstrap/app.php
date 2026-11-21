<?php

use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        // The API is stateless (Sanctum tokens). No web session / CSRF
        // middleware here.
        //
        // ForceJsonResponse is GLOBAL (not in the `api` group): middleware
        // priority sorting runs Authenticate before group middleware, so
        // as group middleware it would arrive too late — the auth
        // middleware would already have tried to redirect the guest to
        // a `login` route that does not exist in this API-only app, and
        // the client would get a 500 instead of a 401. As global
        // middleware it runs first, so every /api request is treated as
        // JSON (401 JSON, validation errors as JSON).
        $middleware->append(\App\Http\Middleware\ForceJsonResponse::class);

        // Hardening headers (nosniff, no framing, CSP, HSTS) on every
        // /api response — see App\Http\Middleware\SecurityHeaders.
        $middleware->appendToGroup('api', \App\Http\Middleware\SecurityHeaders::class);

        // There is no `login` route in this API-only app: guests are
        // never redirected anywhere. (The framework default redirects
        // guests to route('login'), which throws here.)
        $middleware->redirectGuestsTo(fn () => null);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        // API-only backend: an unauthenticated /api request always gets
        // a JSON 401, never a redirect. (Without this, Laravel's
        // Authenticate middleware redirects to the `login` route — which
        // does not exist in this API-only app — and the client gets a
        // 500 instead of a 401 whenever it sends no Accept header.)
        $exceptions->render(function (AuthenticationException $e, Request $request) {
            if ($request->is('api/*')) {
                return response()->json([
                    'code' => 'unauthenticated',
                    'message' => 'Not authenticated.',
                ], 401);
            }

            return null;
        });

        // A missing model (implicit route binding) gets the same generic
        // 404 shape the controllers use — Laravel's default message
        // ("No query results for model [App\Models\...]") would leak the
        // internal class name, and for protected content even confirming
        // the resource type is too much information.
        $exceptions->render(function (ModelNotFoundException $e, Request $request) {
            if ($request->is('api/*')) {
                return response()->json([
                    'code' => 'not_found',
                    'message' => 'Not available.',
                ], 404);
            }

            return null;
        });

        // Implicit route-model binding wraps the ModelNotFoundException
        // in a NotFoundHttpException before it reaches the handler, so
        // the same generic shape is applied to that wrapped form too.
        // (A plain unknown-URL 404 has no such previous exception and
        // keeps the framework rendering.)
        $exceptions->render(function (NotFoundHttpException $e, Request $request) {
            if ($request->is('api/*') && $e->getPrevious() instanceof ModelNotFoundException) {
                return response()->json([
                    'code' => 'not_found',
                    'message' => 'Not available.',
                ], 404);
            }

            return null;
        });
    })->create();
