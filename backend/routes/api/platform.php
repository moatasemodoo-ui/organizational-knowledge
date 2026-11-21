<?php

use App\Http\Controllers\Api\AuditLogController;
use App\Http\Controllers\Api\BackupController;
use App\Http\Controllers\Api\HomeController;
use App\Http\Controllers\Api\MePreferencesController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\OverviewController;
use App\Http\Controllers\Api\SettingsController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Modules 7 + 9 + 10 + 11 + 12 — Audit, notifications, overview,
| settings, backups, preferences — plus the Home page (Step 0)
|--------------------------------------------------------------------------
*/

Route::middleware('auth:sanctum')->group(function () {
    // Home (Step 0): journeys + recent notes + attention counts.
    Route::get('/home', HomeController::class);

    // Notifications (Module 9).
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::post('/notifications/read-all', [NotificationController::class, 'readAll']);
    Route::post('/notifications/{notification}/read', [NotificationController::class, 'read']);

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
});
