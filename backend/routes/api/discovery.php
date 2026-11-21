<?php

use App\Http\Controllers\Api\GraphController;
use App\Http\Controllers\Api\SearchController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Modules 4 + 8 — Unified search and the knowledge graph
|--------------------------------------------------------------------------
*/

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/search', SearchController::class);
    Route::get('/graph', GraphController::class);
});
