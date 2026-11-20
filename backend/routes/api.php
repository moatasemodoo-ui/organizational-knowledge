<?php

use App\Http\Controllers\Api\AccountController;
use App\Http\Controllers\Api\AuditLogController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BackupController;
use App\Http\Controllers\Api\DepartmentController;
use App\Http\Controllers\Api\DocumentController;
use App\Http\Controllers\Api\FileController;
use App\Http\Controllers\Api\GraphController;
use App\Http\Controllers\Api\HandoverController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\HomeController;
use App\Http\Controllers\Api\MePreferencesController;
use App\Http\Controllers\Api\MyTasksController;
use App\Http\Controllers\Api\NoteController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\OverviewController;
use App\Http\Controllers\Api\ProjectController;
use App\Http\Controllers\Api\ResetRequestController;
use App\Http\Controllers\Api\SearchController;
use App\Http\Controllers\Api\SettingsController;
use App\Http\Controllers\Api\TemplateController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
| All routes are under /api. Every route (except the public login and
| reset-request submission) requires a Sanctum token, and every
| controller re-checks AuthorizationService::can() — the golden rule.
| Username-only auth: there is no email anywhere in this system.
*/

Route::get('/health', HealthController::class);

// Public: login + offline password-reset request (generic 202 always).
Route::post('/auth/login', [AuthController::class, 'login']);
Route::post('/auth/reset-requests', [AuthController::class, 'submitResetRequest']);

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/change-password', [AuthController::class, 'changePassword']);

    // Admin-only account management.
    Route::get('/auth/accounts', [AccountController::class, 'index']);
    Route::post('/auth/accounts', [AccountController::class, 'store']);
    Route::post('/auth/accounts/{account}/temporary-password', [AccountController::class, 'issueTempPassword']);
    Route::post('/auth/accounts/{account}/block', [AccountController::class, 'block']);
    Route::post('/auth/accounts/{account}/unblock', [AccountController::class, 'unblock']);

    // Admin-only reset-request review.
    Route::get('/auth/reset-requests', [ResetRequestController::class, 'index']);
    Route::post('/auth/reset-requests/{resetRequest}/approve', [ResetRequestController::class, 'approve']);
    Route::post('/auth/reset-requests/{resetRequest}/reject', [ResetRequestController::class, 'reject']);

    // Departments: tree for everyone, create/archive for Admin / KM.
    Route::get('/departments', [DepartmentController::class, 'index']);
    Route::post('/departments', [DepartmentController::class, 'store']);
    Route::post('/departments/{department}/archive', [DepartmentController::class, 'archive']);

    // Templates (Module 2): list/show for everyone, manage for Admin / KM,
    // suggestions by anyone.
    Route::get('/templates', [TemplateController::class, 'index']);
    Route::post('/templates', [TemplateController::class, 'store']);
    Route::get('/templates/{template}', [TemplateController::class, 'show']);
    Route::put('/templates/{template}', [TemplateController::class, 'update']);
    Route::post('/templates/{template}/retire', [TemplateController::class, 'retire']);
    Route::get('/templates/{template}/versions', [TemplateController::class, 'versions']);
    Route::get('/template-suggestions', [TemplateController::class, 'suggestions']);
    Route::post('/template-suggestions', [TemplateController::class, 'suggest']);

    // Projects (minimal, Phase 2).
    Route::get('/projects', [ProjectController::class, 'index']);
    Route::post('/projects', [ProjectController::class, 'store']);
    Route::post('/projects/{project}/archive', [ProjectController::class, 'archive']);

    // Notes (Module 2).
    Route::get('/notes', [NoteController::class, 'index']);
    Route::post('/notes', [NoteController::class, 'store']);
    Route::post('/notes/from-template', [NoteController::class, 'fromTemplate']);
    Route::get('/notes/{note}', [NoteController::class, 'show']);
    Route::put('/notes/{note}', [NoteController::class, 'update']);
    Route::delete('/notes/{note}', [NoteController::class, 'destroy']);
    Route::post('/notes/{note}/restore', [NoteController::class, 'restore']);
    Route::get('/notes/{note}/draft', [NoteController::class, 'showDraft']);
    Route::put('/notes/{note}/draft', [NoteController::class, 'saveDraft']);
    Route::get('/notes/{note}/versions', [NoteController::class, 'versions']);
    Route::post('/notes/{note}/versions', [NoteController::class, 'saveVersion']);
    Route::get('/notes/{note}/versions/compare', [NoteController::class, 'compare']);
    Route::post('/notes/{note}/versions/{version}/restore', [NoteController::class, 'restoreVersion']);
    Route::get('/notes/{note}/export', [NoteController::class, 'export']);

    // Documents (Module 6): lifecycle + reviewer pool.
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

    // My Tasks (DL-07) + notifications (Module 9, minimal).
    Route::get('/my-tasks', MyTasksController::class);
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::post('/notifications/read-all', [NotificationController::class, 'readAll']);
    Route::post('/notifications/{notification}/read', [NotificationController::class, 'read']);

    // Handover (Module 5): KM / Admin only.
    Route::get('/handovers/directory', [HandoverController::class, 'directory']);
    Route::get('/handovers/{user}/items', [HandoverController::class, 'items']);
    Route::get('/handovers/{user}/suggest', [HandoverController::class, 'suggest']);
    Route::post('/handovers/preview', [HandoverController::class, 'preview']);
    Route::post('/handovers', [HandoverController::class, 'execute']);

    // Discovery (Module 4 — Search, Module 8 — Knowledge Graph).
    Route::get('/search', SearchController::class);
    Route::get('/graph', GraphController::class);

    // Home (Step 0): journeys + recent notes + attention counts.
    Route::get('/home', HomeController::class);

    // My preferences (Modules 9 + 12).
    Route::get('/me/notification-preferences', [MePreferencesController::class, 'notificationPreferences']);
    Route::put('/me/notification-preferences', [MePreferencesController::class, 'updateNotificationPreferences']);
    Route::get('/me/preferences', [MePreferencesController::class, 'preferences']);
    Route::put('/me/preferences', [MePreferencesController::class, 'updatePreferences']);

    // Audit log (Module 7): Admin / KM, CSV export.
    Route::get('/audit-logs', [AuditLogController::class, 'index']);
    Route::get('/audit-logs/export', [AuditLogController::class, 'export']);

    // Overview (Module 10): Admin / KM, PDF + Excel export.
    Route::get('/overview', [OverviewController::class, 'index']);
    Route::get('/overview/export', [OverviewController::class, 'export']);

    // Settings + backups (Module 11): Admin only.
    Route::get('/settings', [SettingsController::class, 'index']);
    Route::put('/settings', [SettingsController::class, 'update']);
    Route::post('/settings/logo', [SettingsController::class, 'logo']);
    Route::get('/settings/backups', [BackupController::class, 'index']);
    Route::post('/settings/backups', [BackupController::class, 'store']);
    Route::post('/settings/backups/{name}/restore', [BackupController::class, 'restore'])
        ->where('name', '[A-Za-z0-9._-]+');
    Route::delete('/settings/backups/{name}', [BackupController::class, 'destroy'])
        ->where('name', '[A-Za-z0-9._-]+');

    // Files (Module 3).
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
