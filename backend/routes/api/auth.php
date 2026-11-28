<?php

use App\Http\Controllers\Api\AccountController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DepartmentController;
use App\Http\Controllers\Api\ResetRequestController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Module 1 — Authentication, accounts, departments
|--------------------------------------------------------------------------
| Username-only auth: there is no email anywhere in this system.
| Login and the reset-request submission are public; everything else
| requires a Sanctum token.
*/

// Public: login + offline password-reset request (generic 202 always).
// Both are rate-limited by name (see AppServiceProvider) — a second
// layer on top of the account lockout, against automated hammering.
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:login');
Route::post('/auth/reset-requests', [AuthController::class, 'submitResetRequest'])->middleware('throttle:reset-requests');

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/change-password', [AuthController::class, 'changePassword']);

    // Admin-only account management.
    Route::get('/auth/accounts', [AccountController::class, 'index']);
    Route::post('/auth/accounts', [AccountController::class, 'store']);
    Route::put('/auth/accounts/{account}', [AccountController::class, 'update']);
    Route::patch('/auth/accounts/{account}', [AccountController::class, 'update']);
    Route::get('/auth/accounts/{account}/sessions', [AccountController::class, 'sessions']);
    Route::delete('/auth/accounts/{account}/sessions', [AccountController::class, 'revokeAllSessions']);
    Route::delete('/auth/accounts/{account}/sessions/{tokenId}', [AccountController::class, 'revokeSession']);
    Route::post('/auth/accounts/{account}/temporary-password', [AccountController::class, 'issueTempPassword']);
    Route::post('/auth/accounts/{account}/block', [AccountController::class, 'block']);
    Route::post('/auth/accounts/{account}/unblock', [AccountController::class, 'unblock']);

    // Admin-only reset-request review.
    Route::get('/auth/reset-requests', [ResetRequestController::class, 'index']);
    Route::post('/auth/reset-requests/{resetRequest}/approve', [ResetRequestController::class, 'approve']);
    Route::post('/auth/reset-requests/{resetRequest}/reject', [ResetRequestController::class, 'reject']);

    // Admin-only handover clearance-upgrade requests (KH-03.4).
    Route::get('/auth/clearance-requests', [AccountController::class, 'clearanceRequests']);
    Route::post('/auth/clearance-requests/{clearanceRequest}/approve', [AccountController::class, 'approveClearanceRequest']);
    Route::post('/auth/clearance-requests/{clearanceRequest}/reject', [AccountController::class, 'rejectClearanceRequest']);

    // Departments: tree for everyone, create/rename/move/archive for System Administrator only (SC-02.2).
    Route::get('/departments', [DepartmentController::class, 'index']);
    Route::post('/departments', [DepartmentController::class, 'store']);
    Route::put('/departments/{department}', [DepartmentController::class, 'update']);
    Route::get('/departments/{department}/move-preview', [DepartmentController::class, 'movePreview']);
    Route::post('/departments/{department}/move', [DepartmentController::class, 'move']);
    Route::get('/departments/{department}/archive-check', [DepartmentController::class, 'archiveCheck']);
    Route::post('/departments/{department}/resolve-blockers', [DepartmentController::class, 'resolveBlockers']);
    Route::post('/departments/{department}/archive', [DepartmentController::class, 'archive']);
});
