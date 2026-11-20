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

- **Notes** — content stored as TipTap JSON + a `plain_text` column (for Phase 4 search). Title unique per department case-insensitively INCLUDING aliases; renaming auto-saves the old title as an alias; a conflict returns `409 title_taken` with a `suggested_title`. `[[Title]]` links bind to the immutable note id and survive renames. Drafts: ONE upserted row per (note, user) in `note_drafts` — autosave never creates a version, is never audited and never indexed. Versions are created ONLY by explicit save-version or restore (restore is non-destructive). Trash keeps a note 30 days. Export: one note, Markdown or PDF (mPDF + the Almarai Arabic font — Arabic renders fully shaped and RTL; see "PDF export" below); links to notes the exporter may not open render as generic "غير متاح".
- **Templates** — the 8 built-in templates are seeded DB definitions (`templates` + `template_versions` + `template_suggestions`): fields (name, label, type, required) + structure; only the placeholders `{date} {user} {department} {title}` and `{field:key}` are allowed. Create/edit/retire: System Administrator / Knowledge Manager only (each edit snapshots the previous definition). Any user can suggest a template. Notes created from a template are fully independent.
- **Projects** — minimal: name, department, owner, `archived_at`; create/list/archive gated by the `manage_projects` capability. Notes and files can belong to a project.
- **Files** — bytes stored under an internal UUID name through the Storage facade (MinIO/S3 in Docker, local disk in dev/tests); metadata in `files`, previous versions in `file_versions`. 5 states: `checking`, `available`, `archived` (read-only, long-term; whole-folder archive/un-archive in one action, KM/Admin), `trashed` (30 days), `purged` (scheduled `files:purge-expired`, daily). Same-name upload in a folder: `409 name_conflict` until the client sends `conflict=replace` (old becomes a previous version) or `conflict=keep_both` (saved as "name (2)"). Blocked extensions (`.exe .bat .sh .msi` …) are rejected at upload; size limit `FILES_MAX_MB` (default 100, `config/files.php`). 7 fixed Business Categories. Folders are a `folder_path` string only — permission is always per file (department + confidentiality). Downloads of confidential files are audited.
- **Virus scan** — `ClamAvService` speaks the clamd INSTREAM protocol over TCP (`CLAMAV_HOST`/`CLAMAV_PORT`). A file becomes `available` only after a clean scan; infected → rejected immediately (record + bytes deleted, NO quarantine, plain reason to the uploader); scanner unreachable → the file stays `checking`, never silently available. `FILES_SCAN_REQUIRED=false` may bypass ONLY for local/testing (default `true`). Verified here three ways: PHPUnit against a fake clamd speaking real INSTREAM (`tests/Support/FakeClamdServer.php`), the real service against a real `clamd` running the **full official virus database** (main.cvd v63 — 3,287,027 signatures; daily.cvd v28189 — 355,874 signatures; bytecode.cvd v339; clamd reports 3,628,279 signatures loaded; EICAR detected by the official `Eicar-Test-Signature`), and end-to-end HTTP uploads with scanning enforced (EICAR rejected with `file_infected`, clean accepted as `available`). Note: in this sandbox `freshclam`'s own downloader cannot traverse the proxy (its proxy settings in `freshclam.conf` were set correctly; transfers still reset), so the official `.cvd` files were downloaded with curl using freshclam's user-agent and placed in `/var/lib/clamav` — a sandbox-only workaround; on a normal machine (and in the Docker stack) `freshclam` works as-is and the repo setup is unchanged.
- **Phase 4 hooks** — `files.extracted_text` exists (nullable) and stays empty; Tika extraction + Meilisearch indexing land in Phase 4 (TODO comments mark the spots). Drafts are never indexed.
- **Key files** — migrations `2026_11_20_000001`–`000004`, `config/files.php`, `config/pdf.php`, services `NoteService` / `TemplateService` / `FileService` / `ClamAvService` / `DocumentContentService` / `PdfExportService`, controllers `NoteController` / `TemplateController` / `ProjectController` / `FileController`, `app/Console/Commands/PurgeExpiredFilesCommand.php`, tests `tests/Feature/NoteTest.php` / `TemplateTest.php` / `ProjectTest.php` / `FileTest.php`.

**Verified on the dev machine (2026-11-20):** `php artisan test` → **OK (77 tests, 297 assertions)** (Phase 1's 39 included); Newman full collection → **47 requests, 62 assertions, 0 failures** (Notes/Files folders use the seeded KM account `1001` — the Auth folder's reset-flow test changes user `1002`'s password; the upload fixture is `docs/api/postman/fixtures/hello.txt`, resolved relative to the collection folder, so run Newman from `docs/api/postman`).

**Limitation fixes (2026-11-20):** the two Phase 2 limitations above were fixed and re-verified the same day — PDF export moved from dompdf to mPDF (see "PDF export" below) and ClamAV was re-verified against the full official virus database (see the Virus scan bullet). `php artisan test` → **OK (79 tests, 305 assertions)**; Newman full collection → **47 requests, 62 assertions, 0 failures** (this time with the real full-database `clamd` enforcing the scans).

## Status — Phase 3 done (2026-11-20): Workflow (Modules 6 + 5)

Document lifecycle, the reviewer pool, My Tasks, notifications (minimal), and handover are implemented (see [`../docs/api/openapi.yaml`](../docs/api/openapi.yaml) v0.5.0):

- **Documents** — a document is created ONLY by promoting a note: `POST /notes/{note}/promote` snapshots the note's **current saved version** (content + plain text) and submits it for review in the same transaction. No saved version → `422 no_saved_version` with guidance; nobody eligible to review → `422 no_eligible_reviewer` with solutions, and the promotion rolls back (no orphan document). **Data model:** the `documents` row holds its own TipTap JSON content (editable while draft, frozen afterwards); each lifecycle version is a NEW row chained by `supersedes_id` — no separate versions table. Approving v2 archives v1 automatically; a KM/Admin can also archive an approved document manually. Rejection returns the document to draft with a **required** written reason (stored on the row, shown to the author, cleared on resubmission). Every transition is audited (`document.created / submitted / claimed / approved / rejected / returned_to_queue / archived / version_created / updated / escalated`).
- **Reviewer pool** — eligibility lives in ONE place, `ReviewService::isEligible()`: (a) `review_approve` capability, (b) department scope, (c) clearance ≥ the document's level — (a)+(b)+(c) are the central `can(user, 'documents.review', item)` — plus (d) not the author. The author never chooses a reviewer: on submit, ALL eligible reviewers get a `document_for_review` notification and the document waits in the shared queue (`GET /review-queue`, also section (a) of My Tasks). The first eligible reviewer to `claim` locks it and decides alone (a non-claimer decision is refused 409). If the claimer has not decided within **2 days**, a Knowledge Manager/Admin can `return-to-queue` (claim cleared, reviewers re-notified, audited). The scheduled **`reviews:escalate`** command (daily) escalates documents in review for **7+ days** exactly once (`escalated_at`): `review_escalated` to the department's Knowledge Managers/Admins + a reminder to the claimer. All timing reads the clock, so tests time-travel.
- **Status banner (DL-07)** — `DocumentService::statusBanner()` computes the plain-language summary server-side (state + what happens next + who must act, e.g. "بانتظار المراجعة — أول مراجع مؤهل يتولاها سيقرر بشأنها"); the document detail response also carries the version `lineage`.
- **My Tasks** — `GET /my-tasks` returns `review_queue` (eligible + unclaimed-or-mine, with `days_waiting`), `handovers_received` (from `handover_transfers`, recent first), and `my_rejected` (my drafts carrying a rejection reason, with the reviewer's name).
- **Notifications (Module 9, minimal)** — `notifications` table + `NotificationService`; types: `document_for_review`, `document_approved`, `document_rejected`, `review_escalated`, `handover_received`. Endpoints: `GET /notifications` (mine, newest first, `unread_count`), `POST /notifications/{id}/read` (mine only, else generic 404), `POST /notifications/read-all`. The bell UI and the remaining type (project archived) are Phase 5.
- **Handover (Module 5)** — KM/Admin only (`can 'handover.manage'`). `GET /handovers/{user}/items` = everything the departing user owns: notes (not trashed), files (not trashed/purged — **per file**, folders are just a `folder_path` string and are expanded file-by-file), documents (any state), projects. `POST /handovers/preview` and `POST /handovers` share `HandoverService::plan()`: per item, the resolved successor (default = "تعيين الكل", or a per-item override) must satisfy the hard rule — recipient's department scope includes the item's department AND recipient clearance ≥ item level (projects have no level: department only). Never downgrade, never force: blocked items stay with the departing user and appear (with Arabic reasons) ONLY in the manager-facing plan — recipients never see them anywhere. Each transfer updates the owner, writes an audit row (`ownership_transferred`) AND a `handover_transfers` row, and sends ONE `handover_received` notification per successor. `GET /handovers/{user}/suggest` ranks candidates: transferable count → same department → collaboration (documents the candidate decided for the departing user + note versions they saved on the departing user's notes — the documented v1 approximation of "recent collaborator"). `GET /handovers/directory` is the minimal picker directory (no phone numbers; the full account list stays Admin-only). **Account-block guard:** `POST /auth/accounts/{id}/block` now refuses `409 owns_items` (+ count) while the user owns anything — complete the handover first; "keep with the KM temporarily" is just a transfer whose successor is the KM (same per-item rule).
- **Seeder change** — the seeded Knowledge Manager `1001` now carries the `review_approve` capability (the natural reviewer in the demo data: root department + confidential clearance makes them eligible for documents in الإدارة العامة and its sub-departments).
- **Key files** — migrations `2026_11_20_000005`–`000007` (documents, notifications, handover_transfers), models `Document` / `Notification` / `HandoverTransfer`, services `DocumentService` / `ReviewService` / `HandoverService` / `NotificationService`, `App\Exceptions\WorkflowException` (machine code + plain message + HTTP status, one shape for all workflow refusals), controllers `DocumentController` / `MyTasksController` / `NotificationController` / `HandoverController`, `EscalateReviewsCommand` + scheduler entry in `routes/console.php`, tests `DocumentLifecycleTest` / `ReviewPoolTest` / `HandoverTest` / `MyTasksTest` / `NotificationTest`.

**Verified on the dev machine (2026-11-20):** `php artisan test` → **OK (111 tests, 548 assertions)** (Phases 1+2 regression green); Newman full collection → **73 requests, 115 assertions, 0 failures** (Workflow folder: promote → queue → claim → approve, v2 reject path with reason, handover blocked-then-happy path, block guard; the serve for the run used the local disk + the fake clamd from `tests/Support/`, as in Phase 2).

## Status — Phase 4 done (2026-11-20): Discovery (Modules 4 + 8)

Unified authorized search + knowledge graph are implemented (see [`../docs/api/openapi.yaml`](../docs/api/openapi.yaml) v0.6.0). Configuration lives in `config/search.php` (`MEILISEARCH_URL`, `MEILISEARCH_KEY`, `MEILISEARCH_INDEX` default `content`, `TIKA_URL` default `http://127.0.0.1:8102` local / `http://tika:8102` in Docker).

- **Text extraction (Apache Tika)** — `ExtractFileTextJob` (queued, 3 tries, backoff 10/30/60 s) runs when a file becomes Available, and when an Archived file lacks text. It sends the stored bytes to `PUT {TIKA_URL}/tika` with `Accept: text/plain` (`App\Services\TikaClient`) and stores the result in `files.extracted_text`. `files.extraction_status` (migration `2026_11_20_000008`): `pending` → `done` (text stored, capped at 2M chars) | `no_text` (Tika answered empty/whitespace — a scanned image; the file API and search results expose `extraction_note = file_scanned_no_text`, shown to users as "هذا الملف صورة، لا يمكن البحث داخل نصه") | `failed` (Tika unreachable after retries — the file stays Available; only its inner text is unsearchable) | `unsupported` (types that cannot hold text — zip, audio, video — are never sent to Tika). **No OCR anywhere.** After extraction the file is (re)indexed. With a `sync` queue (local dev/tests) a down Tika marks the file `failed` immediately instead of failing the upload request.
- **Index (Meilisearch)** — one index, documents shaped `{id: "note-1"|"file-2"|"document-3", type, item_id, title, body, tags, department_id, project_id, author_id, confidentiality_rank (0/1/2), confidentiality_level, extraction_status, updated_at, updated_at_ts}`; searchable: title/body/tags; filterable: type, department_id, project_id, tags, author_id, confidentiality_rank, updated_at_ts. **Eligibility:** note = not trashed AND has a saved version (body = latest version's plain text); file = Available or Archived (body = extracted text); document = Approved or Archived. `SearchIndexService` builds/removes documents; `SyncSearchIndexJob` carries the syncs (dispatched from note version save/restore + trash/restore, file transitions incl. folder archive and replace, document approve/archive, handover ownership changes). Sync NEVER throws — failures are logged so a down index can never fail a user request. `php artisan search:reindex-all` rebuilds the index from the database (counts printed per type).
- **Authorization on every query** — `AuthorizationService::accessibleDepartmentIds(user)` returns the departments the user can read (own + active sub-departments; the own department stays readable when archived, mirroring `can()` exactly — `can()` itself is unchanged). `SearchService` builds the Meilisearch filter starting with `department_id IN (accessible) AND confidentiality_rank <= caller's rank`, then the optional type/department/project/tag/author/date filters; totals come from the filtered query only. **Fallback:** any Meilisearch failure → PostgreSQL search over title/tags/plain text/extracted text with the SAME authorization in SQL, merged and paginated, answered with `degraded: true` (snippet = plain excerpt, no `<em>`). Empty `q` → empty result set, `degraded: false`.
- **Knowledge graph** — `GraphService` BFS from the focus (depth 1 default, max 2) over note [[links]] (both directions), `documents.note_id`, shared `project_id`, shared note tags. Every candidate node must pass the central `can()` read check (`notes.read` / `files.read` / `documents.read`) — unauthorized neighbours are dropped with their edges and never expanded. **Hard cap 100 nodes** (`config/search.php`), `truncated: true` when hit. Unauthorized/missing focus → the generic 404.
- **Local services (dev machine)** — REAL services were run and verified here, not fakes: Meilisearch **v1.13.0** (single binary from GitHub releases) on `127.0.0.1:7700`, and Apache Tika **3.2.3** server jar (Maven Central) on `127.0.0.1:8102` under OpenJDK 21. Both live OUTSIDE the repo (`~/workspace/local-services/`) and are never committed. Verified end-to-end: Arabic .docx → text extracted; Arabic PDF (Almarai) → text extracted; image-only PDF → `no_text`. The PHPUnit suite uses the real local services when they are up (dedicated `content_test` index, flushed per test class) and skips the live tests when they are down; the job's failure paths are covered with a stubbed Tika client. In Docker, `docker-compose.yml` passes `MEILISEARCH_URL=http://meilisearch:7700` / `TIKA_URL=http://tika:8102` to app+worker, and the `tika` service runs on port 8102 (`command: ["-p", "8102"]`).

**Verified on the dev machine (2026-11-20):** `php artisan test` → **OK (135 tests, 652 assertions)** (Phases 1–3 regression green); Newman full collection → **82 requests, 130 assertions, 0 failures** (Search folder: index-on-save-version, file found by an inner word after real Tika extraction, viewer invisibility `total 0`, graph shape + unauthorized-focus 404; the serve for the run used the local disk + fake clamd + the REAL local Meilisearch/Tika above, sync queue).

## Status — Phase 5 done (2026-11-20): Platform (Modules 7 + 9 + 10 + 11 + 12) — implementation complete

Audit, the notifications centre, the manager Overview, Settings + Backup and the display preferences are implemented (see [`../docs/api/openapi.yaml`](../docs/api/openapi.yaml) v0.7.0). Migration `2026_11_20_000009` adds `settings`, `user_notification_preferences` and `user_preferences`.

- **Audit (Module 7)** — `GET /audit-logs` + `GET /audit-logs/export` (CSV, UTF-8 BOM), gated by the central `can()` actions `audit.view` / `overview.view` / `settings.manage` (Admin + KM for audit/overview; Admin only for settings). Filters: actor_id, action, item_type, item_id, from, to. The log holds change-events only — reads and ordinary searches are never written, and viewing the log is not logged. **Retention:** `php artisan audit:archive-yearly` (scheduled yearly) moves rows older than 5 years into `storage/app/audit-archives/audit-YYYY.json.gz` (gzipped JSON lines) and deletes them from the table.
- **Notifications (Module 9)** — Delivered types: `document_for_review`, `document_approved`, `document_rejected`, `review_escalated`, `handover_received`, `password_reset_requested` (to all active System Administrators when a new reset request is created), `project_archived` (to the project owner when someone else archives it). Documents have no expiry in v1. **Mandatory rule:** `document_for_review` + `handover_received` can never be muted — `NotificationService::notify()` ignores mute rows for them and `PUT /me/notification-preferences` answers 422 `mandatory_notification`; all other types honour `user_notification_preferences`.
- **Overview (Module 10)** — `OverviewService::forUser()` computes the six cards ONLY over `AuthorizationService::accessibleDepartmentIds()` (Admin = all departments). **Ongoing handovers** = users with ≥1 `handover_transfers` row who still own items, plus `transfers_last_30_days`. **Title rule:** counts include everything in scope; list titles are included only when the caller passes `can()` for the item, else `title: null` + `title_hidden: true`. Most-active-users uses this month's `audit_logs` (names + counts only). Export: `GET /overview/export?format=pdf` (existing mPDF service) or `format=xlsx` (**maatwebsite/excel**, `App\Exports\OverviewExport`, one sheet per card); other formats → 422.
- **Settings (Module 11)** — `SettingsService` (defaults = the old hard-coded behaviour; per-request cache of stored rows). Keys — organization: `org_name`, `org_logo_path`, `default_language`; content: `files_max_mb` (100), `trash_days` (30); security: `password_min_length` (8), `login_max_attempts` (5), `login_lock_minutes` (15), `reset_temp_block_attempts` (3), `reset_permanent_block_attempts` (6), `max_sessions` (5). **Wiring:** `AuthService` (lockout, session cap, reset thresholds), `ChangePasswordRequest` (min length), `UploadFileRequest` (max KB), `FileService::purgeExpired()` (trash days) all read the service — changing a value changes behaviour immediately (proven by tests). `PUT /settings` validates per key (unknown keys 422; reset_permanent must exceed reset_temp). `POST /settings/logo` stores via the Storage facade. There are no email/SMTP settings anywhere, by design.
- **Backup (Module 11)** — `BackupService` writes zips to `storage/app/backups` (the list is a directory scan, so it survives a restore): `manifest.json` + the database + the default disk's `files/` tree (skipped with a manifest note over 500 MB total). **Dump methods:** `sqlite-file` (copy of a file-backed SQLite DB), `pg-dump` (`pg_dump` binary on PostgreSQL), else `pdo-json` (portable JSON export of every table — the method used by the local test suite). **Restore limits:** requires `{confirm: true}`; a `pre-restore-…` backup is always taken first; JSON restores delete children-first and insert parents-first in **foreign-key dependency order** (alphabetical order loses rows to cascade deletes); the sqlite-file path works only on file-backed SQLite; the pg-dump path only on PostgreSQL. Restoring replaces `audit_logs` too — the `backup.created` row of a backup taken after the restored point survives only inside the pre-restore backup. All actions audited.
- **Preferences + Home (Module 12)** — `user_preferences` (`date_calendar` gregorian|hijri, `numerals` western|eastern) via `GET/PUT /me/preferences`, also embedded in `GET /auth/me`'s user object. `GET /home` returns the journey entries with `can()`-computed visibility, the caller's latest 5 authorized notes, and the pending counts.

**Verified on the dev machine (2026-11-20):** `php artisan test` → **OK (165 tests, 832 assertions; 2 skipped — the Almarai-font PDF tests)** (Phases 1–4 regression green after the settings wiring); Newman full collection → **99 requests, 166 assertions, 0 failures** (Platform folder: home, overview + PDF/XLSX exports, audit list + CSV, settings round trip, backup create/list, notification preferences incl. the mandatory 422, display preferences; Newman must run from `docs/api/postman/` so fixture paths resolve).

## PDF export

Note PDFs are rendered by `App\Services\PdfExportService` with **mPDF** (the only PDF engine; dompdf was removed). mPDF shapes Arabic with full OpenType layout (`useOTL`), so letters are connected, lam-alef ligatures form, and the document is RTL — verified visually from a rendered page (connected letters, correct order, real bold) both in a standalone harness and end-to-end through `GET /api/notes/{id}/export?format=pdf`.

- **Font: Almarai** (Regular + Bold). Why not Noto Naskh Arabic or Amiri? Both were evaluated first and are **incompatible with mPDF's OpenType parser**: their required lam-alef ligatures are implemented as GSUB contextual substitutions (Format 3), which mPDF explicitly does not support — it refuses the font with a `FontException`. Almarai's GSUB uses only single + ligature substitutions, which mPDF fully supports. Font substitution inside mPDF is disabled (`autoLangToFont`/`autoScriptToLang` off): the configured font is the only font used.
- **The font is never committed** (`.ttf` files are binaries). The Docker image downloads both files into `storage/fonts/` during the build (see `backend/Dockerfile`, stable URLs at github.com/google/fonts). For local development, download the same two files once:

  ```bash
  mkdir -p backend/storage/fonts
  curl -L -o backend/storage/fonts/Almarai-Regular.ttf https://github.com/google/fonts/raw/main/ofl/almarai/Almarai-Regular.ttf
  curl -L -o backend/storage/fonts/Almarai-Bold.ttf https://github.com/google/fonts/raw/main/ofl/almarai/Almarai-Bold.ttf
  ```

  `backend/.gitignore` excludes `storage/fonts/*.ttf`.
- **Configuration:** `config/pdf.php` — `PDF_FONT_PATH` env points at the Regular file (default `storage/fonts/Almarai-Regular.ttf`); the Bold file is expected next to it (override with `PDF_FONT_BOLD_PATH`).
- **Missing font = loud failure:** the service logs the missing path and the export answers `500 pdf_unavailable`. It never falls back silently to a font that would print disconnected Arabic letters. (In tests, the PDF test skips itself when the font is not installed; the missing-font behaviour has its own test.)
- mPDF needs the PHP `gd` extension — installed in `backend/Dockerfile` and required to run the backend locally.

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
php artisan test           # runs the full suite (111 tests)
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
