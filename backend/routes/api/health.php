<?php

use App\Http\Controllers\Api\HealthController;
use Illuminate\Support\Facades\Route;

// Health check: public, used by Docker and uptime checks.
Route::get('/health', HealthController::class);
