<?php

use App\Http\Controllers\Api\DocumentController;
use App\Http\Controllers\Api\HandoverController;
use App\Http\Controllers\Api\MyTasksController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Modules 6 + 5 — Document lifecycle, review pool, handover, My Tasks
|--------------------------------------------------------------------------
*/

Route::middleware('auth:sanctum')->group(function () {
    // Documents: lifecycle + reviewer pool.
    Route::post('/notes/{note}/promote', [DocumentController::class, 'promote']);
    Route::get('/documents', [DocumentController::class, 'index']);
    Route::get('/documents/{document}', [DocumentController::class, 'show']);
    Route::put('/documents/{document}', [DocumentController::class, 'update']);
    Route::post('/documents/{document}/submit', [DocumentController::class, 'submit']);
    Route::post('/documents/{document}/claim', [DocumentController::class, 'claim']);
    Route::post('/documents/{document}/approve', [DocumentController::class, 'approve']);
    Route::post('/documents/{document}/reject', [DocumentController::class, 'reject']);
    Route::post('/documents/{document}/return-to-queue', [DocumentController::class, 'returnToQueue']);
    Route::post('/documents/{document}/new-version', [DocumentController::class, 'newVersion']);
    Route::post('/documents/{document}/archive', [DocumentController::class, 'archive']);
    Route::get('/review-queue', [DocumentController::class, 'reviewQueue']);

    // My Tasks (DL-07).
    Route::get('/my-tasks', MyTasksController::class);

    // Handover: KM / Admin only.
    Route::get('/handovers/directory', [HandoverController::class, 'directory']);
    Route::get('/handovers/temporary-custody', [HandoverController::class, 'temporaryCustody']);
    Route::get('/handovers/{user}/items', [HandoverController::class, 'items']);
    Route::get('/handovers/{user}/suggest', [HandoverController::class, 'suggest']);
    Route::post('/handovers/preview', [HandoverController::class, 'preview']);
    Route::post('/handovers', [HandoverController::class, 'execute']);
    Route::post('/handovers/clearance-requests', [HandoverController::class, 'requestClearanceUpgrade']);
    Route::post('/handovers/keep-temporarily', [HandoverController::class, 'keepTemporarily']);
});
