<?php

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
| All routes are under /api. Every route (except the public login and
| reset-request submission) requires a Sanctum token, and every
| controller re-checks AuthorizationService::can() — the golden rule.
|
| The routes are split by module into the files under routes/api/ and
| loaded from here, so each module's routes live in exactly one place:
|
|   health.php     — health check
|   auth.php       — Module 1: authentication, accounts, departments
|   notes.php      — Module 2: notes and templates
|   files.php      — Module 3: files and folders
|   projects.php   — projects (shared by Notes, Files and Documents)
|   workflow.php   — Modules 6 + 5: document lifecycle, review, handover
|   discovery.php  — Modules 4 + 8: search and knowledge graph
|   platform.php   — Modules 7 + 9 + 10 + 11 + 12 + Home
*/

require __DIR__.'/api/health.php';
require __DIR__.'/api/auth.php';
require __DIR__.'/api/notes.php';
require __DIR__.'/api/files.php';
require __DIR__.'/api/projects.php';
require __DIR__.'/api/workflow.php';
require __DIR__.'/api/discovery.php';
require __DIR__.'/api/platform.php';
