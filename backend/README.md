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

## Status — Phase 1 done (2026-11-19): Access (Module 1)

Username-only authentication is implemented and tested (see [`../docs/api/openapi.yaml`](../docs/api/openapi.yaml)):

- **Accounts** — username (employee number, unique), full name, phone (required), one base role (`system_administrator`, `knowledge_manager`, `contributor`, `viewer`) + 2 optional capabilities (`manage_projects`, `review_approve`), department, clearance (`public`, `internal`, `confidential`), status. No email column anywhere.
- **Passwords** — Argon2id (`HASH_DRIVER=argon2id`), minimum 8 characters for everyone. Admin-issued one-time temporary password, valid 7 days, forced change on first login; returned once, only to the admin.
- **Login rules** — 5 failed logins → 15-minute lock; maximum 5 sessions (a 6th login revokes the oldest token); password change invalidates other sessions.
- **Offline reset** — user submits username + full name + phone; the API always answers the same generic 202. 3 failed attempts → 30-minute block; 6 → permanent block (Disabled), unlockable only by an admin in person, who issues a new temporary password.
- **Authorization** — the real rule lives in `app/Services/AuthorizationService.php` (`can()`): role/capability + department (membership includes active sub-departments; archived departments are read-only history) + clearance + item state. Deny by default; every controller calls it.
- **Departments** — tree (`GET /departments`), create + archive (Admin / Knowledge Manager); archiving is blocked while active sub-departments exist, and the blocker is returned in-screen.
- **Audit** — append-only `audit_logs` table (change-events only: login success, login lockout, reset request, user creation, temp-password issue, block/unblock, department changes). No audit UI yet — that is Phase 5.
- **Key files** — migrations `2026_11_19_000000`–`000005`, models `User` / `Department` / `UserCapability` / `PasswordResetRequest` / `AuditLog`, services `AuthService` / `AuthorizationService` / `AuditService`, controllers `AuthController` / `AccountController` / `DepartmentController` / `ResetRequestController`, seeders `DepartmentSeeder` / `UserSeeder`, tests `tests/Feature/AuthTest.php`, `ResetRequestTest.php`, `DepartmentTest.php`, `tests/Unit/AuthorizationServiceTest.php`.

**Verified on the dev machine (2026-11-19):** `php artisan test` → **OK (39 tests, 152 assertions)**; `php artisan serve` (SQLite file DB) + live curl checks (login, me, provisioning, forced change, departments tree, reset flow) all pass; Newman run of the Postman collection → **32 requests, 41 assertions, 0 failures**. The Docker Compose stack itself has not been started here (containers cannot run in this sandbox) and still needs the user's-machine check (`docker compose up -d --build`).

**Bugs fixed while building Phase 1 (worth knowing):**
- Sanctum 4 does not load its own migrations — the project owns `personal_access_tokens` via migration `2026_11_19_000000`.
- Phase 0 set `sanctum.guard` to `['api']` while the `api` guard itself uses the Sanctum driver — infinite guard recursion. Fixed: `sanctum.guard` is `['web']` (a session `web` guard exists only for Sanctum to check first).
- `php artisan test` used to run PHPUnit against PostgreSQL: the wrapper boots Laravel (loading `.env`) before spawning PHPUnit, and Laravel 12 reads `$_SERVER` before `$_ENV`, so `phpunit.xml` values could not win. Fixed: `phpunit.xml` uses `force="true"` and the `RunTestsCommand` wrapper unsets the DB variables in the child process.
- Unauthenticated API calls without an `Accept` header returned a 500: Laravel 12's auth middleware calls `route('login')` before throwing, and no `login` route exists in this API-only app. Fixed: global `ForceJsonResponse` middleware (group middleware runs after Authenticate due to priority sorting, so it must be global) + `redirectGuestsTo(fn () => null)` + a JSON 401 render for `AuthenticationException`.
- The test app instance persists across HTTP calls in one test and the auth guard caches the first user — `tests/TestCase.php` now forgets guards before every request so each request re-authenticates from its own token, like production.
- `mockery/mockery` was missing from dev dependencies (needed by `RefreshDatabase`); added to `composer.json` (dev).

## Status — Phase 2 done (2026-11-20): Content (Modules 2 + 3)

Notes, templates, projects and files are implemented (see [`../docs/api/openapi.yaml`](../docs/api/openapi.yaml) v0.4.0):

- **Notes** — content stored as TipTap JSON + a `plain_text` column (for Phase 4 search). Title unique per department case-insensitively INCLUDING aliases; renaming auto-saves the old title as an alias; a conflict returns `409 title_taken` with a `suggested_title`. `[[Title]]` links bind to the immutable note id and survive renames. Drafts: ONE upserted row per (note, user) in `note_drafts` — autosave never creates a version, is never audited and never indexed. Versions are created ONLY by explicit save-version or restore (restore is non-destructive). Trash keeps a note 30 days. Export: one note, Markdown or PDF (`barryvdh/laravel-dompdf`); links to notes the exporter may not open render as generic "غير متاح". Known limitation: dompdf's Arabic shaping is weak in PDF export.
- **Templates** — the 8 built-in templates are seeded DB definitions (`templates` + `template_versions` + `template_suggestions`): fields (name, label, type, required) + structure; only the placeholders `{date} {user} {department} {title}` and `{field:key}` are allowed. Create/edit/retire: System Administrator / Knowledge Manager only (each edit snapshots the previous definition). Any user can suggest a template. Notes created from a template are fully independent.
- **Projects** — minimal: name, department, owner, `archived_at`; create/list/archive gated by the `manage_projects` capability. Notes and files can belong to a project.
- **Files** — bytes stored under an internal UUID name through the Storage facade (MinIO/S3 in Docker, local disk in dev/tests); metadata in `files`, previous versions in `file_versions`. 5 states: `checking`, `available`, `archived` (read-only, long-term; whole-folder archive/un-archive in one action, KM/Admin), `trashed` (30 days), `purged` (scheduled `files:purge-expired`, daily). Same-name upload in a folder: `409 name_conflict` until the client sends `conflict=replace` (old becomes a previous version) or `conflict=keep_both` (saved as "name (2)"). Blocked extensions (`.exe .bat .sh .msi` …) are rejected at upload; size limit `FILES_MAX_MB` (default 100, `config/files.php`). 7 fixed Business Categories. Folders are a `folder_path` string only — permission is always per file (department + confidentiality). Downloads of confidential files are audited.
- **Virus scan** — `ClamAvService` speaks the clamd INSTREAM protocol over TCP (`CLAMAV_HOST`/`CLAMAV_PORT`). A file becomes `available` only after a clean scan; infected → rejected immediately (record + bytes deleted, NO quarantine, plain reason to the uploader); scanner unreachable → the file stays `checking`, never silently available. `FILES_SCAN_REQUIRED=false` may bypass ONLY for local/testing (default `true`). Verified here three ways: PHPUnit against a fake clamd speaking real INSTREAM (`tests/Support/FakeClamdServer.php`), the real service against a real `clamd` (minimal local signature DB with the EICAR signature — the full virus DB cannot be downloaded through this sandbox's proxy), and end-to-end HTTP uploads (EICAR rejected, clean accepted).
- **Phase 4 hooks** — `files.extracted_text` exists (nullable) and stays empty; Tika extraction + Meilisearch indexing land in Phase 4 (TODO comments mark the spots). Drafts are never indexed.
- **Key files** — migrations `2026_11_20_000001`–`000004`, `config/files.php`, services `NoteService` / `TemplateService` / `FileService` / `ClamAvService` / `DocumentContentService`, controllers `NoteController` / `TemplateController` / `ProjectController` / `FileController`, `app/Console/Commands/PurgeExpiredFilesCommand.php`, tests `tests/Feature/NoteTest.php` / `TemplateTest.php` / `ProjectTest.php` / `FileTest.php`.

**Verified on the dev machine (2026-11-20):** `php artisan test` → **OK (77 tests, 297 assertions)** (Phase 1's 39 included); Newman full collection → **47 requests, 62 assertions, 0 failures** (Notes/Files folders use the seeded KM account `1001` — the Auth folder's reset-flow test changes user `1002`'s password; the upload fixture is `docs/api/postman/fixtures/hello.txt`, resolved relative to the collection folder, so run Newman from `docs/api/postman`).

## Seeded accounts (development / demo ONLY — never real user data)

`php artisan migrate:fresh --seed` creates 2 departments (الإدارة العامة, with sub-department الشؤون الإدارية) and 4 accounts. Every account starts with the one-time temporary password **`ChangeMe1`** (valid 7 days from seeding) and must change it on first login:

| Username | Full name | Role | Department | Clearance | Phone |
|---|---|---|---|---|---|
| `admin` | مدير النظام | System Administrator | الإدارة العامة | confidential | 0500000000 |
| `1001` | مدير المعرفة | Knowledge Manager | الإدارة العامة | confidential | 0500000001 |
| `1002` | مساهم تجريبي | Contributor | الشؤون الإدارية | internal | 0500000002 |
| `1003` | مشاهد تجريبي | Viewer | الشؤون الإدارية | public | 0500000003 |

## Local setup

```bash
cd backend
cp .env.example .env
composer install
php artisan key:generate
php artisan migrate
php artisan serve          # API on http://localhost:8000
php artisan test           # runs the full suite (77 tests)
```

To verify against SQLite instead of PostgreSQL (no Docker needed):

```bash
DB_CONNECTION=sqlite DB_DATABASE=/tmp/okp-phase1.sqlite php artisan migrate:fresh --seed
DB_CONNECTION=sqlite DB_DATABASE=/tmp/okp-phase1.sqlite php artisan serve   # API on http://localhost:8000
```

Postman (from the repo root, with the API running on a freshly seeded DB):

```bash
newman run docs/api/postman/Organizational-Knowledge-Platform.postman_collection.json \
  -e docs/api/postman/Local.postman_environment.json
```

Or run the whole stack with Docker Compose from the repo root
(`docker compose up -d --build`) — see the root `README.md`.
`vendor/` is never committed; run `composer install` after every clone.

## First slice — done

**Module 1 — Authentication & Authorization** (see [`../docs/05-modules.md`](../docs/05-modules.md) and [`../ROADMAP.md`](../ROADMAP.md)): username-only accounts (no email anywhere), admin-issued one-time temporary password (7 days), 4 base roles + 2 capabilities, department scope, 3 confidentiality levels. The matching frontend work is in `../frontend/` under the same slice name.

Local development runs in Docker Compose (see `ROADMAP.md` Phase 0): Laravel + PostgreSQL + MinIO + Meilisearch + Apache Tika + ClamAV in one stack. There is no email/SMTP service in the stack.
