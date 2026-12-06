<?php

use App\Http\Controllers\Api\NoteController;
use App\Http\Controllers\Api\TemplateController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Module 2 — Notes and templates
|--------------------------------------------------------------------------
*/

Route::middleware('auth:sanctum')->group(function () {
    // Templates: list/show for everyone, manage for Admin / KM,
    // suggestions by anyone.
    Route::get('/templates', [TemplateController::class, 'index']);
    Route::post('/templates', [TemplateController::class, 'store']);
    Route::get('/templates/{template}', [TemplateController::class, 'show']);
    Route::put('/templates/{template}', [TemplateController::class, 'update']);
    Route::post('/templates/{template}/retire', [TemplateController::class, 'retire']);
    Route::get('/templates/{template}/versions', [TemplateController::class, 'versions']);
    Route::get('/template-suggestions', [TemplateController::class, 'suggestions']);
    Route::post('/template-suggestions', [TemplateController::class, 'suggest']);

    // Notes.
    Route::get('/notes', [NoteController::class, 'index']);
    Route::post('/notes', [NoteController::class, 'store']);
    Route::post('/notes/from-template', [NoteController::class, 'fromTemplate']);
    Route::get('/notes/{note}', [NoteController::class, 'show']);
    Route::put('/notes/{note}', [NoteController::class, 'update']);
    Route::post('/notes/{note}/rename', [NoteController::class, 'rename']);
    Route::get('/notes/{note}/backlinks', [NoteController::class, 'backlinks']);
    Route::delete('/notes/{note}/aliases/{alias}', [NoteController::class, 'retireAlias']);
    Route::delete('/notes/{note}', [NoteController::class, 'destroy']);
    Route::post('/notes/{note}/restore', [NoteController::class, 'restore']);
    Route::get('/notes/{note}/draft', [NoteController::class, 'showDraft']);
    Route::put('/notes/{note}/draft', [NoteController::class, 'saveDraft']);
    Route::get('/notes/{note}/versions', [NoteController::class, 'versions']);
    Route::post('/notes/{note}/versions', [NoteController::class, 'saveVersion']);
    Route::get('/notes/{note}/versions/compare', [NoteController::class, 'compare']);
    Route::post('/notes/{note}/versions/{version}/restore', [NoteController::class, 'restoreVersion']);
    Route::get('/notes/{note}/export', [NoteController::class, 'export']);
});
