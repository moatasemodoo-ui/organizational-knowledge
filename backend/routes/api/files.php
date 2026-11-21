<?php

use App\Http\Controllers\Api\FileController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Module 3 — Files and folders
|--------------------------------------------------------------------------
*/

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/files', [FileController::class, 'index']);
    Route::post('/files', [FileController::class, 'store']);
    Route::post('/files/archive-folder', [FileController::class, 'archiveFolder']);
    Route::get('/files/{file}', [FileController::class, 'show']);
    Route::get('/files/{file}/download', [FileController::class, 'download']);
    Route::get('/files/{file}/preview', [FileController::class, 'preview']);
    Route::get('/files/{file}/versions', [FileController::class, 'versions']);
    Route::post('/files/{file}/trash', [FileController::class, 'trash']);
    Route::post('/files/{file}/restore', [FileController::class, 'restore']);
    Route::post('/files/{file}/purge', [FileController::class, 'purge']);
});
