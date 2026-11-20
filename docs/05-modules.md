# 5. Modules

12 modules. Each row names the requirement IDs that define it — implement against those IDs in the Simplified Requirements, not against this summary.

| # | Module | Requirements | Notes |
|---|---|---|---|
| 1 | User Authentication & Authorization | UA-01 – UA-07, DOA-01, CA-01, PR-01 | Username-only accounts (no email), admin-issued one-time temporary password (7 days), forced change on first login, reset by username + name + phone request (3 failed = 30-min block, 6 = permanent block), 5 failed logins → 15-min lock, max 5 sessions, 4 base roles + 2 capabilities, department scope, 3 confidentiality levels, Argon2 hashing |
| 2 | Knowledge Vault (Notes) | KV-01 – KV-13 | TipTap WYSIWYG editor (Markdown storage-only, hidden), rule-based format assistant (no AI), smart autosave drafts, versions, undo/redo (last 100 steps), `[[links]]`, aliases, tags, 8 built-in templates, trash 30 days, file refs, graph link, export, one-button promotion to Managed Document |
| 3 | File Management | FM-01 – FM-07 | Whole-folder upload, 100 MB per file, 7 fixed Business Categories, ClamAV scan-then-available (reject outright, no quarantine), Apache Tika extraction, preview/download, 5 states: Checking, Available, Archived (new, read-only, searchable), Trashed 30 days, Purged |
| 4 | Search Engine | SE-01 – SE-05 | Unified authorized search (Meilisearch + Apache Tika), relevance ranking, typo tolerance, highlighted snippets, filters + pagination, PostgreSQL fallback (titles/tags only) |
| 5 | Knowledge Handover | KH-01 – KH-05 | Ownership transfer from one list, per-item recipient clearance check, blocked items with 3 guided solutions, account cannot be disabled while items are still owned |
| 6 | Document Lifecycle Management | DL-01 – DL-07 | Draft → In Review → Approved → Archived; reviewer pool (first qualified reviewer to claim decides alone); rejection returns to Draft with a reason; approved documents are never edited directly (new version instead); My Tasks page + plain-language status banner |
| 7 | Audit & Activity Logging | AL-01 – AL-05 | Change-events only (never reads or ordinary searches), append-only, ≥ 5y retention, authorized CSV export |
| 8 | Knowledge Graph | KG-01 – KG-04 | Focused read-only graph built on demand (focus + direct neighbours), max 100 nodes per view, only authorized nodes/edges, PNG export |
| 9 | Notifications | NT-01 – NT-04 | Exactly 6 in-system types (review & handover mandatory, others mutable), header control, no email |
| 10 | Reporting & Analytics | RP-01 – RP-04 | One manager Overview page with 6 cards, authorized aggregates only, PDF/Excel export |
| 11 | System Configuration | SC-01 – SC-05 | One settings page, 5 sections: Organization, Departments, Content, Security, Backup. No email/SMTP settings anywhere |
| 12 | Internationalization | I18N-01 – I18N-05 | Arabic RTL default, English LTR via one toggle, UI strings only translated (user content never auto-translated), Gregorian default with optional Hijri display, Western numerals default with optional Eastern Arabic numerals |

## As built — Phase 2 (2026-11-20)

**Module 2 (Notes)** — TipTap JSON is the editor source, with a `plain_text` column kept for Phase 4 search. Titles are unique per department case-insensitively including aliases; a rename auto-saves the old title as an alias, and a conflict answers with a suggested alternative title. Note links bind to the immutable note id. Drafts are one upserted row per (note, user) and never become versions; versions come only from explicit save or restore. The format assistant is a deterministic rule engine in the frontend (`frontend/src/lib/format-assistant.ts`) with 15 rules, each offering a one-click fix; it never blocks saving. Templates are database definitions (8 seeded) with fields + structure and only the placeholders {date} {user} {department} {title} / {field:key}; KM/Admin manage them, anyone can suggest one. Export is one note at a time (text file or PDF — mPDF with the Almarai font, fully shaped RTL Arabic; the font is downloaded at Docker build time, never committed). links the reader may not open render as generic unavailable text. The one-button promotion to a Managed Document belongs to Module 6 (Phase 3) and is not built yet.

**Module 3 (Files)** — bytes live under internal UUID names via the Storage facade; metadata in the database. Five states (Checking, Available, Archived, Trashed 30 days, Purged by the daily `files:purge-expired` command). Whole-folder archive/un-archive is one action (KM/Admin). Same-name uploads ask: replace (old becomes a previous version) / keep both ("name (2)") / cancel. Blocked extensions are rejected at upload; the size limit is configurable (`FILES_MAX_MB`, default 100). ClamAV (INSTREAM over TCP) must pass before a file becomes Available; an unscannable file stays Checking. `extracted_text` stays empty until Phase 4 (Tika + Meilisearch).

## Build order (Term 2)
Phase 0: repository + Docker Compose skeleton → Phase 1: Module 1 (Access) → Phase 2: Modules 2 + 3 (Content) → Phase 3: Modules 6 + 5 (Workflow) → Phase 4: Modules 4 + 8 (Discovery) → Phase 5: Modules 7 + 9 + 10 + 11 + 12 (Platform). See `ROADMAP.md`.
