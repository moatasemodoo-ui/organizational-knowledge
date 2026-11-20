# Progress — Organizational Knowledge Platform

> **For supervisors:** this file is the daily follow-up record.
> Every work day, the team adds one dated entry below (newest first) explaining **what was actually done**, not just what was planned.
> Commits and Pull Requests are the evidence; this file is the summary.
>
> **للمشرفين:** هذا الملف هو سجل المتابعة اليومية.
> في كل يوم عمل يضيف الفريق إدخالاً جديداً بتاريخ اليوم (الأحدث أولاً) يشرح **ما تم إنجازه فعلاً**، وليس ما تم التخطيط له فقط.
> الـ Commits والـ Pull Requests هي الدليل، وهذا الملف هو الملخص.

## How to update (rules for the team)

1. Add a new entry at the **top** of the log below, dated `YYYY-MM-DD`.
2. One entry per work day, even if the work was small — write "no progress today" honestly rather than leaving a gap.
3. Every item must name: the **module**, the **Requirement IDs** (e.g. `UA-02`, `KV-02`), the **files changed**, and the **PR / commit** that proves it.
4. Do not delete old entries. If something changed direction, add a new entry saying so.
5. Supervisors review this file + the commit history, almost daily.

## Log

### 2026-11-19 — Phase 1 done: Access (Module 1) — username-only auth, roles, departments, offline reset

- **Done:**
  - **Backend** — Migrations + models for `users` (username unique, full name, phone required, role, clearance, department, status, temp-password + lockout + reset counters; NO email column), `departments` (tree, `archived_at`), `user_capabilities` (2 capabilities), `password_reset_requests`, `audit_logs` (append-only, change-events only). Real `AuthorizationService::can()` (role/capability + department incl. active sub-departments + clearance + item state; archived departments/items read-only; deny by default). `AuthService`: Argon2id, min 8 chars, admin-issued one-time temp password (7 days, forced change), 5 failed logins → 15-min lock, max 5 Sanctum sessions (6th revokes oldest), password change invalidates other sessions, offline reset (username + name + phone must all match; generic 202 always; 3 fails → 30-min block; 6 fails → Disabled, admin-only unblock + new temp password). Endpoints: `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password`, `GET/POST /auth/accounts`, `POST /auth/accounts/{id}/temporary-password|block|unblock`, `POST /auth/reset-requests` (public), `GET /auth/reset-requests`, `POST /auth/reset-requests/{id}/approve|reject`, `GET/POST /departments`, `POST /departments/{id}/archive` (blocked while active sub-departments exist, blockers returned). Seeders: departments (الإدارة العامة + الشؤون الإدارية) + 4 accounts, all temp password `ChangeMe1`: `admin`, `1001`, `1002`, `1003` (see `backend/README.md`). `openapi.yaml` updated to v0.3.0 to match the built API exactly (added accounts list/block/unblock, reset approve/reject, departments; reset-request POST is always 202, the draft's 423 there was removed).
  - **Tests** — `php artisan test` → **OK (39 tests, 152 assertions)**: login success/failure, 5-fail lockout + expiry, 6th session revokes oldest, expired temp password, change-password rules + session invalidation, provisioning (validation, non-admin 403, temp password once), block/unblock, reset flow (generic 202, 3-fail block, 6-fail Disabled, approve/reject, admin-only list), departments (tree, create roles, archive blockers), `can()` unit tests (role/dept/clearance/state/archived).
  - **Postman** — Auth folder filled with 26 real requests + tests (login, me, lockout ×5 → 423, provisioning, forced change, reset flow, approve, departments, logout); Newman run against a live `php artisan serve` (freshly seeded SQLite DB) → **32 requests, 41 assertions, 0 failures**. Other folders stay placeholders.
  - **Frontend** — Login page (username + password, lockout message with remaining minutes, forgot-password request form), forced-change-password screen, admin Users page (list, create form with temp password shown ONCE + copy button, issue temp password, block/unblock), Departments page (tree, create, archive with in-screen blockers), Reset-requests page (pending list, approve → temp password once / reject), header shows the logged-in user + logout, routes guarded (no token → `/login`; temp password → change-password only; wrong role → "no permission" page), sidebar admin entries filtered by role. Axios interceptor + auth context + React Query hooks. `npm run build` passes; lint 0 errors (28 warnings, same categories as the template's own files). No "My sessions" page (never approved — the 5-session limit is server-side only).
  - **Bugs fixed while building** — Sanctum 4 ships no auto-loaded migrations (project now owns `personal_access_tokens`); Phase 0's `sanctum.guard: ['api']` recursed forever (now `['web']`); `php artisan test` ran against PostgreSQL because Laravel 12 reads `$_SERVER` before `$_ENV` (fixed in `phpunit.xml` with `force="true"` + the test wrapper unsetting DB vars); unauthenticated API calls without an `Accept` header returned 500 (global `ForceJsonResponse` middleware + `redirectGuestsTo(fn () => null)` + JSON 401 render — group middleware was too late because priority sorting runs Authenticate first); test auth-guard caching across requests in one test (fixed in `tests/TestCase.php`); `mockery/mockery` added as a dev dependency.
- **Module / Requirements:** Module 1 — UA-01–UA-07, DOA-01, CA-01, PR-01.
- **Files:** `backend/` (migrations `2026_11_19_000000`–`000005`, `config/hashing.php`, `config/auth.php`, `config/sanctum.php`, `bootstrap/app.php`, `app/Models/*`, `app/Services/AuthService.php` + `AuditService.php` + `AuthorizationService.php`, `app/Http/Controllers/Api/*`, `app/Http/Requests/*`, `app/Http/Resources/UserResource.php`, `app/Http/Middleware/ForceJsonResponse.php`, `database/seeders/*`, `database/factories/*`, `tests/Unit/AuthorizationServiceTest.php`, `tests/Feature/AuthTest.php` + `ResetRequestTest.php` + `DepartmentTest.php`, `tests/TestCase.php`, `app/Console/Commands/RunTestsCommand.php`, `phpunit.xml`, `composer.json` + `composer.lock`, `.env.example`, `README.md`), `frontend/` (`src/services/api.ts` + `auth.ts`, `src/contexts/auth-context.tsx`, `src/hooks/use-admin.ts`, `src/pages/auth/login.tsx` + `change-password.tsx`, `src/pages/app/admin/users.tsx` + `departments.tsx` + `reset-requests.tsx` + `shared.tsx`, `src/pages/app/forbidden.tsx`, `src/App.tsx`, `src/main.tsx`, sidebar data/types/index, header user-dropdown, `src/messages/ar.json` + `en.json`, `README.md`), `docs/api/openapi.yaml`, `docs/api/postman/*`, `README.md`, `ROADMAP.md`, `PROGRESS.md`
- **PR / Commit:** Phase 1 commit prepared locally (511 files), not yet on `main` — the GitHub push is pending Ahmed's approval; the write-approval card timed out while he was logged out (2026-11-19).
- **Tests:** `php artisan test` → OK (39 tests, 152 assertions); Newman → 32 requests, 41 assertions, 0 failures; live curl checks (login, me, provisioning, forced change, departments, reset flow) all pass; `npm run build` passes.
- **Next:** Phase 2 — Content (Modules 2 + 3): Notes (TipTap editor, 8 templates, smart autosave, versions) and Files (upload, 5 states, whole-folder archive).
- **Blockers:** GitHub push — needs Ahmed to say "retry the push" and approve the write card while it runs; until then Phase 1 exists only in the local copy. **Not verified here:** the Docker Compose stack itself (containers cannot run in this sandbox) — still needs the user's-machine check (`docker compose up -d --build`); frontend click-through in a real browser (build + served HTML verified, interactions not yet clicked through).

### 2026-11-19 — PHP fixed on the dev machine: backend now runs and is tested through Artisan

- **Done:** PHP 8.3.6 installed (with mbstring, xml, curl, zip, pgsql, sqlite3, bcmath, intl) and Composer 2.11.2 installed (downloaded with curl — PHP's own downloader does not use this machine's proxy). `composer install` ran clean in `backend/` (Laravel Framework 12.73.0, Sanctum 4, PHPUnit 11.5.58). **Finding:** Laravel 12 removed the framework's built-in `php artisan test` command (no `TestCommand` class in the installed framework), so the project now ships its own thin wrapper `app/Console/Commands/RunTestsCommand.php` — `php artisan test` runs `vendor/bin/phpunit` and streams the output. Also fixed the missing `tests/Unit/` directory (added `AuthorizationServiceTest.php`: the `can()` stub denies by default). **Verified here:** `php artisan test` → **OK (3 tests, 4 assertions)**; `php artisan serve` + `curl /api/health` → `{"status":"ok"}`, HTTP 200. This corrects the Phase 0 entry below, which said PHP could not be installed here — it now can, and the backend is verified. Docker still not installed here, so the Compose stack itself still needs the user's-machine check (`docker compose up -d --build`).
- **Module / Requirements:** Phase 0 scaffold — no module requirements yet (Phase 1 starts UA-01–UA-07).
- **Files:** `backend/app/Console/Commands/RunTestsCommand.php`, `backend/tests/Unit/AuthorizationServiceTest.php`, `backend/composer.lock`, `backend/README.md`, `PROGRESS.md`
- **PR / Commit:** fix commit on `main` (development repository).

### 2026-11-19 — Phase 0 scaffold complete: running skeleton (frontend shell, Laravel API, Docker Compose)

- **Done:**
  - **Frontend** — TailAdmin v2.5.1 (free React version) downloaded fresh from `TailAdmin/free-react-tailwind-admin-dashboard` (main branch) into `frontend/`, cleaned up as the UI shell: eCommerce demo dashboard, demo data, calendar/profile/auth/charts demo pages and the "Purchase Plan" sidebar upsell removed; sidebar now has only the 9 system pages (Home, My Tasks, Notes, Files, Search, Review, Handover, Overview, Settings) as placeholders; Arabic is the default locale with RTL (`defaultLocale: "ar"`, Noto Sans Arabic font, Arabic in the language dropdown, English toggle kept); `@tanstack/react-query` 5.108.0 and `axios` 1.21.1 added. `npm run build` passes (verified twice: `tsc -b && vite build`, ✓ built in ~6s). No email/SMTP, AI, OCR or Elasticsearch anywhere in the frontend (demo email inputs renamed to username, demo emails removed).
  - **Backend** — Laravel 12 skeleton in `backend/` (hand-written: `composer.json` with `laravel/framework ^12`, `laravel/sanctum ^4`, `league/commonmark`, S3/MinIO filesystem; `bootstrap/app.php`, `config/` for app/auth/database/queue/filesystems/cache/session/cors/sanctum/logging, `routes/api.php` with one endpoint `GET /api/health` → `{"status":"ok"}`, `app/Services/AuthorizationService.php` stub — central `can($user, $action, $item)` returning false until Phase 1 implements the rule, `app/Models/User.php` minimal (username, no email field), jobs migration, `tests/Feature/HealthTest.php`). `composer.json` validated as JSON; PHP syntax spot-checked (balanced braces). **Not verified here:** PHP could not be installed on this machine (apt package lists would not populate), so `composer install`, `php artisan --version` and `php artisan test` have NOT been run — they must run on the user's machine via Docker (`docker compose up -d --build`) before Phase 1.
  - **Docker** — root `docker-compose.yml` (8 services: app, worker, nginx, postgres:16, minio, meilisearch, tika, clamav; named volumes for postgres/minio/meilisearch; healthchecks; only ports 3000 frontend, 8000 api, 9001 MinIO console on localhost) + `backend/Dockerfile` (PHP 8.3-FPM) + `docker/nginx/default.conf` (serves the built frontend, proxies `/api` to the app) + `docker/minio/README.md` (bucket setup). YAML syntax validated. **Not verified here:** Docker is not installed on this machine, so the stack has not been started here.
  - **API tests** — Postman collection added: `docs/api/postman/Organizational-Knowledge-Platform.postman_collection.json` (v2.1; folders Health, Auth, Notes, Files, Search, Workflow, Platform; the Health request has tests asserting status 200 and `body.status == "ok"`; other folders hold one placeholder request each). `Local.postman_environment.json` updated (`base_url` → `http://localhost:8000`). Collection JSON validated.
  - **Docs** — root `README.md` gained a "Run it" section (prerequisites, clone, `cp .env.example .env`, `docker compose up -d`, http://localhost:3000, health check, MinIO console, "no login yet in Phase 0" note); `ROADMAP.md` marks Phase 0 done and Phase 1 in progress; root `.env.example` added.
- **Module / Requirements:** Phase 0 scaffold — no module requirements yet (Phase 1 starts UA-01–UA-07).
- **Files:** `frontend/` (TailAdmin v2.5.1 shell, 9 placeholder pages, `package.json`, `LICENSE-TAILADMIN.md`), `backend/` (Laravel 12 skeleton, `composer.json`, `Dockerfile`, `.env.example`, `app/Services/AuthorizationService.php`, `routes/api.php`, `tests/Feature/HealthTest.php`), `docker-compose.yml`, `docker/nginx/default.conf`, `docker/minio/README.md`, `.env.example`, `docs/api/postman/Organizational-Knowledge-Platform.postman_collection.json`, `docs/api/postman/Local.postman_environment.json`, `README.md`, `ROADMAP.md`, `PROGRESS.md`
- **PR / Commit:** Phase 0 commit `e6f6ed9` on `main` (development repository).

### 2026-11-18 — Development repository created; all docs updated to the Simplified Requirements

- **Done:**
  - Development repository created under the development account: `ahmedsaeedalasali-a11y/organizational-knowledge-platform` (private, empty), after the development account was connected and accepted as a collaborator on the main repository.
  - Main repository structure copied into the development repository in one commit (`3da995e`): all 31 text files verified present (root docs, `.github/`, `backend/`, `frontend/`, `docs/`). The 2 binary files (Term 1 documentation Word file, v1.0 requirements PDF) were not copied by the tool and still need manual upload.
  - All documentation updated from the original v1.0 requirements to the **Simplified Requirements** (approved 2026-11-15): 4 base roles + 2 capabilities (no standalone Project Manager / Reviewer roles); 3 confidentiality levels (Restricted merged into Confidential); username-only authentication with **no email anywhere**; minimum password 8 for everyone; admin-issued one-time temporary password valid 7 days; reset by username + full name + phone request (3 failed = 30-minute block, 6 = permanent block); TipTap WYSIWYG editor with Markdown storage-only and hidden, no AI, no OCR; 8 note templates; 5 file states including new Archived state; Meilisearch + Apache Tika search (Elasticsearch/OpenSearch removed); 4-state document lifecycle with reviewer-pool claim model; handover as ownership transfer with per-item clearance check; audit of change-events only (5-year retention); 6 in-system notification types only; one manager Overview page with 6 cards; one settings page with 5 sections; Arabic RTL default + English toggle; stack React 19 + TypeScript (TailAdmin v2.5.1 shell) / Laravel REST / PostgreSQL / MinIO / Meilisearch + Tika / ClamAV / Docker Compose.
  - Updated files: `README.md`, `ROADMAP.md`, `SECURITY.md`, `CONTRIBUTING.md`, `docs/README.md`, `docs/01-overview.md`, `docs/05-modules.md`, `docs/06-auth-and-authorization.md`, `docs/08-team-workflow.md`, `docs/09-two-team-organization.md`, `docs/glossary.md`, `docs/api/README.md`, `docs/api/openapi.yaml` (auth endpoints rewritten to username-only, no email fields), `docs/api/postman/Local.postman_environment.json` (email test value replaced by username), `docs/documentation/README.md`, `docs/requirements/README.md`, `backend/README.md`, `frontend/README.md`. Old log entries below are kept unchanged as the historical record.
- **Module / Requirements:** All 12 modules as description — implementation follows the Simplified Requirements (UA, KV, FM, SE, KH, DL incl. new DL-07, AL, KG, NT, RP, SC-01–SC-05, I18N).
- **Files:** `README.md`, `ROADMAP.md`, `SECURITY.md`, `CONTRIBUTING.md`, `docs/README.md`, `docs/01-overview.md`, `docs/05-modules.md`, `docs/06-auth-and-authorization.md`, `docs/08-team-workflow.md`, `docs/09-two-team-organization.md`, `docs/glossary.md`, `docs/api/README.md`, `docs/api/openapi.yaml`, `docs/api/postman/Local.postman_environment.json`, `docs/documentation/README.md`, `docs/requirements/README.md`, `backend/README.md`, `frontend/README.md`, `PROGRESS.md`
- **PR / Commit:** docs update commit `9f97a7b` on `main` (development repository).
- **Status:** Documentation now matches the Simplified Requirements. All future development happens only in the development repository; the main repository stays as reference.
- **Next:** Upload the 2 binary files (Term 1 documentation Word file, v1.0 requirements PDF) to the development repository by hand; then start Phase 0 scaffold (TailAdmin v2.5.1 frontend, Laravel skeleton, Docker Compose).

---

### 2026-11-07 — Two-team setup for Term 2 (backend + frontend) prepared as PR #3

- **Done:**
  - Two-team organization agreed: backend team (2 students, Laravel API + database, `backend/`) and frontend team (2 students, React + TypeScript, `frontend/`), lead/owner Ahmed Alasali (API contract, review, merging only by owner).
  - Setup files prepared (structure only, no app code): `backend/README.md` + `.gitkeep`, `frontend/README.md` + `.gitkeep`, API contract `docs/api/openapi.yaml` (Module 1 Auth draft) + `docs/api/README.md`, organization doc `docs/09-two-team-organization.md`; updated `CODEOWNERS` (owner for all folders until team usernames are confirmed — no usernames guessed), `CONTRIBUTING.md`, `README.md`, `ROADMAP.md`, `docs/08-team-workflow.md`, `docs/README.md`, PR template.
  - Postman added for API documentation and testing (team lead's choice, 2026-11-07): collection `docs/api/postman/Organizational-Knowledge-Platform.postman_collection.json` (Auth: Register, Login, Logout, Me — matches `openapi.yaml` exactly, each request with a test, Login saves the token automatically), environment `docs/api/postman/Local.postman_environment.json` (local test values only, no real secrets), guide `docs/api/postman/README.md`. Rule: change `openapi.yaml` first, then the collection.
  - PR #2 merged earlier today as commit 41f7148 (Term 1 documentation on `main`); branch protection restored after the one-time owner bypass.
- **Module / Requirements:** Term 2 organization — all 12 modules as implementation plan; first slice Module 1 Authentication.
- **Files:** `backend/README.md`, `backend/.gitkeep`, `frontend/README.md`, `frontend/.gitkeep`, `docs/api/README.md`, `docs/api/openapi.yaml`, `docs/09-two-team-organization.md`, `.github/CODEOWNERS`, `.github/PULL_REQUEST_TEMPLATE.md`, `CONTRIBUTING.md`, `README.md`, `ROADMAP.md`, `docs/08-team-workflow.md`, `docs/README.md`, `PROGRESS.md`
- **PR / Commit:** PR #3 (chore/setup-two-team-structure) — merge by owner only.
- **Status:** Setup prepared as a PR, not yet merged. Team contacts received 2026-11-07: backend oalsoufi07@gmail.com + mohammed-qas (GitHub, confirmed), frontend ibrahimfaiznashwan@gmail.com + Moatasem.dev@gmail.com; invites with Write access sent 2026-11-07, CODEOWNERS updated with @mohammed-qas for `backend/`. Still needed: GitHub usernames of the 3 email-invited members (to complete CODEOWNERS and assign issues), and the 2 supervisors' contacts.
- **Next:** Merge PR #3, then create the Term 2 milestone, labels, project board, and the first Auth-slice issues (backend + frontend).

---

### 2026-11-07 — Term 1 documentation added (Chapters 1–4); Term 2 implementation begins

- **Done:**
  - Term 1 is complete: system analysis, requirements gathering, and system design.
  - Project documentation added as `docs/documentation/Organizational-Knowledge-Platform-Documentation.docx` (71 pages, ~14,800 words): Chapter 1 Introduction, Chapter 2 Background and Literature Review, Chapter 3 Requirements Analysis and Modeling, Chapter 4 Project Design, plus References and Appendices A–E. A folder README (`docs/documentation/README.md`) summarises the chapters, the Term 1 → Term 2 status, and what the document does not claim (no implemented system, no rendered diagrams, no test results yet).
  - Requirements PDF merged to `main` earlier today as PR #1 (merge commit afa1f92, `docs/requirements/requirements-v1.pdf`).
  - Branch protection on `main` applied (rule 85999593) and restored after a one-time owner bypass for PR #1.
- **Module / Requirements:** Term 1 documentation — all 12 modules as analysis and design; implementation is Term 2.
- **Files:** `docs/documentation/Organizational-Knowledge-Platform-Documentation.docx`, `docs/documentation/README.md`, `ROADMAP.md`, `README.md`, `docs/README.md`, `PROGRESS.md`
- **PR / Commit:** PR #2 — merged 2026-11-07 as commit 41f7148 (owner-authored, one-time bypass).
- **Status:** Term 1 complete. Term 2 in progress: implement the project and the system.
- **Next:** Merge the documentation PR, then start Term 2 implementation (Module 1 Authentication, Module 3 File Upload, Module 2 Basic Editor).

---

### 2026-11-07 — Repo setup & requirements review

- **Done:**
  - Analysis and design completed; Requirements Document (134 pages) read and understood.
  - Private GitHub repo created: `AhmedAlasali/organizational-knowledge-platform` (empty, `main`).
  - Repo prepared as **organization & roadmap only — no implementation code**: project description (`README.md`), roadmap (`ROADMAP.md`), team instructions for cloning, forking, branching, pushing and Pull Requests (`CONTRIBUTING.md`, `docs/08-team-workflow.md`), project docs (`docs/01-overview.md`, `docs/05-modules.md`, `docs/06-auth-and-authorization.md`, `docs/glossary.md`), repository settings (`.gitignore`, `.gitattributes`, `.editorconfig`, issue & PR templates, `CODEOWNERS`), policies (`LICENSE` MIT, `SECURITY.md`, `CODE_OF_CONDUCT.md`).
  - `PROGRESS.md` created at the assistant supervisor's request for daily follow-up.
- **Module / Requirements:** Repo setup — covers all 12 modules as description and roadmap; implementation not started yet.
- **Files:** `README.md`, `ROADMAP.md`, `CONTRIBUTING.md`, `docs/01-overview.md`, `docs/05-modules.md`, `docs/06-auth-and-authorization.md`, `docs/08-team-workflow.md`, `docs/glossary.md`, `PROGRESS.md`
- **Status:** Organization & roadmap only — no code folders, no code files. Next step is decided by the team lead, then Term 1: Authentication, File Upload, Basic Editor.
- **Next:** Push this trimmed repo to GitHub, set up branch protection on `main` (PR + review, no direct push/merge), invite the 5 team members and the main supervisor and the assistant supervisor, then start Term 1.

---

## Template for a new day (copy this)

```markdown
### YYYY-MM-DD — <short title>

- **Done:**
  - <what was completed, in concrete terms>
- **Module / Requirements:** <e.g. Module 1 — UA-02, UA-03>
- **Files:** <paths changed>
- **PR / Commit:** <#NN / <short SHA>>
- **Tests:** <what was run, result>
- **Next:** <what comes tomorrow>
- **Blockers:** <anything waiting on a supervisor / teammate, or "none">
```
