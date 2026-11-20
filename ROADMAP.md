# Roadmap — Organizational Knowledge Platform

> This is the plan, not the code. Implementation folders and code are added later, in later steps, by the team itself — following [`CONTRIBUTING.md`](CONTRIBUTING.md).
> The plan follows the **Simplified Requirements**. The original v1.0 requirements are superseded.

## Principles

- **Single organization only** (v1). No multi-organization, no external notification channels, no real-time collaborative editing, no AI, no OCR, no email in v1.
- **Authorization is revalidated at request time**, against the source — never trusted from the search index alone. One central check, `can(user, action, item)`.
- **Notes are informal** (no formal lifecycle). **Managed Documents are formal**: `Draft → In Review → Approved → Archived`.
- **Audit records are append-only**, retained 5 years, and record change-events only.
- **Bilingual from the start**: Arabic (RTL, default) and English (LTR).
- **Simple first:** plain Arabic, at most 3 steps per task, smart defaults. Never cut a feature to simplify — simplify the complexity only.

## Term 1 — Foundation ✅ COMPLETE

Term 1 tasks — **system analysis, requirements gathering, and system design** — are complete.

The Term 1 deliverable is the project documentation: [`docs/documentation/Organizational-Knowledge-Platform-Documentation.docx`](docs/documentation/Organizational-Knowledge-Platform-Documentation.docx) (71 pages) — Chapter 1 Introduction, Chapter 2 Background and Literature Review, Chapter 3 Requirements Analysis and Modeling, Chapter 4 Project Design, plus References and Appendices A–E — together with the original Requirements Document ([`docs/requirements/requirements-v1.pdf`](docs/requirements/requirements-v1.pdf)) and this repository's organization and roadmap.

Note: the Term 1 document and the v1.0 requirements describe the **original** requirements. Implementation follows the **Simplified Requirements** instead (see `docs/requirements/`).

Nothing is merged to `main` without a Pull Request + review (see [`CONTRIBUTING.md`](CONTRIBUTING.md)).

## Term 2 — Implementation ▶️ IN PROGRESS

Term 2 tasks are to **implement the project and the system**: establish the codebase and environments, implement the Laravel API and React interface (TailAdmin v2.5.1 shell), create migrations and background processes, integrate storage / scanning / extraction / search / notifications, then verify, deploy, and evaluate the integrated system.

Implementation order (phases):

- **Phase 0 — Scaffold:** ✅ DONE (2026-11-19) — repository structure, TailAdmin v2.5.1 frontend cleaned up (Arabic RTL default), Laravel skeleton, Docker Compose stack (Laravel, PostgreSQL, MinIO, Meilisearch, Apache Tika, ClamAV), Postman collection skeleton.
- **Phase 1 — Access (Module 1):** ✅ DONE + PUSHED (2026-11-20, commit `834bd0e`) — username-only login, admin-issued one-time temporary password (7 days), forced change on first login, reset by username + name + phone request (3/6 rule), 4 base roles + 2 capabilities, department scope, 3 confidentiality levels. Verified: `php artisan test` OK (39 tests, 152 assertions); Newman 32 requests / 41 assertions / 0 failures; `npm run build` passes.
- **Phase 2 — Content (Modules 2 + 3):** ✅ DONE (2026-11-20) — Notes (TipTap editor, 8 seeded templates as data, smart autosave drafts that never create versions, saved versions with restore/compare, title uniqueness incl. aliases, links bound to note ids, rule-based format assistant with 15 rules, export) and Files (upload with ClamAV scan before available, 5 states, same-name replace/keep-both, whole-folder archive, trash 30 days + purge command). Verified: `php artisan test` OK (77 tests, 297 assertions — Phase 1 regression green); Newman full collection 47 requests / 62 assertions / 0 failures; vitest 20 passed; `npm run build` passes; ClamAV verified against a fake clamd in tests AND a real clamd here (details in PROGRESS.md 2026-11-20).
- **Phase 3 — Workflow (Modules 6 + 5):** ✅ DONE (2026-11-20) — document lifecycle (4 states; one-button promotion from a note's saved version, atomic with the review submit; approved never edited — draft successors chained by supersedes, approving v2 archives v1; rejection returns to draft with a required written reason), the reviewer pool (capability + department + clearance + not-the-author; shared queue; first to claim decides alone; 2-day stale-claim return by KM/Admin; daily `reviews:escalate` at 7 days), My Tasks + plain-language status banner, handover as per-item ownership transfer (department + clearance rule, never downgraded; preview = execute plan; 409 `owns_items` account-block guard), and the minimal notifications table + endpoints (5 workflow types). Verified: `php artisan test` OK (111 tests, 548 assertions — Phases 1+2 regression green); Newman full collection 73 requests / 115 assertions / 0 failures; vitest 20 passed; `npm run build` passes.
- **Phase 4 — Discovery (Modules 4 + 8):** ✅ DONE (2026-11-20) — unified authorized search (Meilisearch index fed by queued jobs; authorization filter — department scope + clearance rank — applied to every query; PostgreSQL fallback with `degraded: true`; Apache Tika extraction job with pending/done/no_text/failed/unsupported statuses, scanned-image PDFs get the plain "هذا الملف صورة" note, never OCR) and the knowledge graph (BFS over note links / document→note / shared project / shared tag, every node passes the central `can()` check, hard cap 100 nodes). Verified: `php artisan test` OK (135 tests, 652 assertions — Phases 1–3 regression green); Newman full collection 82 requests / 130 assertions / 0 failures (run against REAL local Meilisearch 1.13.0 + REAL Tika 3.2.3); vitest 20 passed; `npm run build` passes.
- **Phase 5 — Platform (Modules 7 + 9 + 10 + 11 + 12):** ✅ DONE (2026-11-20) — audit viewer + CSV export + `audit:archive-yearly` (5-year retention), the completed notifications centre (7 delivered types incl. password_reset_requested + project_archived; mute preferences with the mandatory pair protected), manager Overview (6 cards, department-scoped, titles filtered through `can()`, PDF/XLSX export), one settings page (5 sections) with the numbers wired live into auth/files/password validation, backups (zip + manifest; sqlite copy / pg_dump / portable PDO-JSON; confirm-gated restore with a pre-restore safety backup), display preferences (Hijri calendar + Eastern numerals), and the real Home page. Verified: `php artisan test` OK (165 tests, 832 assertions — Phases 1–4 regression green); Newman full collection 99 requests / 166 assertions / 0 failures; vitest 20 passed; `npm run build` passes. **All phases complete — the implementation is finished.**

## Term 2 organization — two teams

Term 2 is implemented by two sub-teams in one repository (see [`docs/09-two-team-organization.md`](docs/09-two-team-organization.md)):

- **Backend team (2 students)** — Laravel REST API + database, in `backend/`.
- **Frontend team (2 students)** — React + TypeScript (TailAdmin v2.5.1), in `frontend/`.
- **Lead / owner (Ahmed Alasali)** — API contract, review, and merging (only he approves, rejects, or merges a Pull Request).

Work is done in vertical slices: both teams work on the same module at the same time, against the API contract in `docs/api/openapi.yaml`. First slice: Module 1 Authentication.

## Milestones (GitHub)

- **Term 1 — Complete** — analysis, requirements gathering, system design (documentation merged as PR #2).
- **Term 2 — Implementation** — Phase 0 scaffold, then Phase 1 Access, Phase 2 Content, Phase 3 Workflow, Phase 4 Discovery, Phase 5 Platform.

Labels used on GitHub: `backend`, `frontend`, `api`, `database`, `ui`, `bug`, `docs`. One Issue per requirement slice, split into a backend Issue and a frontend Issue, tracked on the GitHub Projects board.

## How progress is tracked

- GitHub Issues (one per requirement slice) + GitHub Projects board.
- [`PROGRESS.md`](PROGRESS.md) — one dated entry per work day, newest first, for the supervisors to follow almost daily.
- Pull Requests link their Issue and Requirement ID(s).
