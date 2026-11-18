<?php

use App\Http\Controllers\Api\HealthController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
| All routes are under /api. Phase 0 exposes only the health check.
| Phase 1 adds /auth/* (username-only login) behind the same prefix.
| Every future route must call AuthorizationService::can() — see
| app/Services/AuthorizationService.php for the golden rule.
*/

Route::get('/health', HealthController::class);
