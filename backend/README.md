# Backend — Laravel REST API + Database

> **Team:** the 2 backend students. **Owner / lead:** Ahmed Alasali (@AhmedAlasali).
> This folder holds the whole backend: the Laravel API and the database (migrations + seeders).
> The frontend team never edits files in here, and the backend team never edits files in `../frontend/`.

## What goes here (added by the backend team, in later steps)

- Laravel application: `app/`, `routes/api.php`, `config/`, `database/migrations/`, `database/seeders/`
- Stack: Laravel 12 REST API, PostgreSQL (only database, source of truth), MinIO file storage, Meilisearch + Apache Tika search, ClamAV scanning, Laravel queue for background jobs (extraction, scanning, indexing, backup), Sanctum tokens
- API only — no Blade views, no frontend pages. Every feature is exposed as a REST endpoint.
- Tests: `tests/Feature/` and `tests/Unit/` (run `php artisan test` before every Pull Request).

## Rules for this folder

1. **API contract first.** Before building an endpoint, agree it with the frontend team and write it in [`../docs/api/openapi.yaml`](../docs/api/openapi.yaml) — path, method, request, response, error codes. The frontend builds against that contract (with mock data if needed) while you build the real endpoint.
2. **Database changes only through migrations.** Never edit the database by hand, never commit a `.sqlite` file or a database dump. Seed data goes in seeders, never real user data.
3. **Authorization is revalidated at request time** through one central `can(user, action, item)` check (base role / capability + department + clearance + status) on every endpoint, never trusted from the client or the search index. The check lives in exactly one place and is never re-defined per module.
4. **No secrets in this folder.** Real `.env` is never committed (see [`.gitignore`](../.gitignore)). Copy `.env.example` to `.env` locally and fill in your own local values.
5. **One branch, one slice:** `backend/<module>-<short-name>`, e.g. `backend/auth-login`. See [`../CONTRIBUTING.md`](../CONTRIBUTING.md) and [`../docs/08-team-workflow.md`](../docs/08-team-workflow.md).

## Status — Phase 0 scaffold (2026-11-19)

The Laravel 12 skeleton is in place: `app/`, `routes/api.php`, `config/`, `database/migrations/`, `tests/`. The only endpoint so far is `GET /api/health` → `{"status":"ok"}`. The central authorization check exists as a stub in `app/Services/AuthorizationService.php` (`can()` returns false until Phase 1 implements the rule). No users, roles, or tables exist yet — Phase 1 (Access) adds them.

**Verified on the dev machine (2026-11-19):** PHP 8.3.6 + Composer 2.11.2, `composer install` clean (Laravel 12.73.0, Sanctum 4, PHPUnit 11.5.58), `php artisan test` → OK (3 tests, 4 assertions), `php artisan serve` + `curl /api/health` → `{"status":"ok"}` HTTP 200. Note: Laravel 12 removed the framework's built-in `test` command, so this project ships its own wrapper in `app/Console/Commands/RunTestsCommand.php` — `php artisan test` runs PHPUnit. The Docker Compose stack itself has not been started here (no Docker on this machine) and still needs the user's-machine check.

## Local setup

```bash
cd backend
cp .env.example .env
composer install
php artisan key:generate
php artisan migrate
php artisan serve          # API on http://localhost:8000
php artisan test           # runs tests/Feature/HealthTest.php
```

Or run the whole stack with Docker Compose from the repo root
(`docker compose up -d --build`) — see the root `README.md`.
`vendor/` is never committed; run `composer install` after every clone.

## First slice

**Module 1 — Authentication & Authorization** (see [`../docs/05-modules.md`](../docs/05-modules.md) and [`../ROADMAP.md`](../ROADMAP.md)): username-only accounts (no email anywhere), admin-issued one-time temporary password (7 days), 4 base roles + 2 capabilities, department scope, 3 confidentiality levels. The matching frontend work is in `../frontend/` under the same slice name.

Local development runs in Docker Compose (see `ROADMAP.md` Phase 0): Laravel + PostgreSQL + MinIO + Meilisearch + Apache Tika + ClamAV in one stack. There is no email/SMTP service in the stack.
