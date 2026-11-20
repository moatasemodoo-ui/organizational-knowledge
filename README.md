# Organizational Knowledge Platform

> A single-organization platform to capture, organize, and preserve institutional knowledge — so expertise does not leave with the people who hold it.

**منصة لتوثيق الخبرات المؤسسية** — منصة لمنظمة واحدة لتوثيق المعرفة المؤسسية وحفظها وتنظيمها، حتى لا تضيع الخبرة عند مغادرة الموظفين أو تغيير الفرق.

| | |
|---|---|
| **University** | Sana'a University — Faculty of Computer & Information Technology, Computer Science |
| **Project** | Graduation Project (Team of 5) |
| **Repository** | Private — [ahmedsaeedalasali-a11y/organizational-knowledge-platform](https://github.com/ahmedsaeedalasali-a11y/organizational-knowledge-platform) (development repository; the original main repository `AhmedAlasali/organizational-knowledge-platform` is kept as reference) |
| **Status** | Term 1 complete (analysis, requirements, design — see [`docs/documentation/`](docs/documentation/)). **Term 2 implementation COMPLETE (2026-11-20): all five phases are built, tested and pushed** — Phase 0 scaffold, Phase 1 Access, Phase 2 Content, Phase 3 Workflow, Phase 4 Discovery, Phase 5 Platform. The system is feature-complete per the Simplified Requirements; see [`ROADMAP.md`](ROADMAP.md) and [`PROGRESS.md`](PROGRESS.md). |
| **Stack** | React 19 + TypeScript (TailAdmin v2.5.1 UI shell) · Laravel 12 REST API · PostgreSQL · MinIO · Meilisearch + Apache Tika · ClamAV · Docker Compose |
| **Requirements** | Simplified Requirements (English full-format edition) — the authority for implementation. See [`docs/requirements/`](docs/requirements/). The original v1.0 requirements are superseded and must not be implemented. |
| **Languages** | العربية (RTL, default) · English (LTR) |

> **Important — what this repository is, and what it is not:**
> This repository contains the project description, the roadmap, the team instructions, and the repository settings — plus the Term 2 implementation: the `backend/` Laravel API and the `frontend/` React app, the Docker Compose stack, and the API contract in `docs/api/`.
> Phase 0 provides a **running skeleton only** (frontend shell, `GET /api/health`, empty database). Phase 1 (Access) is done: username-only login, 4 base roles + 2 capabilities, department tree, 3 confidentiality levels, and the offline password-reset flow. Phase 2 (Content) is done: notes with the TipTap editor, templates and versions, and files with virus scan and 5 states.

## Run it

Prerequisites (all free): **Git**, **Docker Desktop**, **Node.js 20+** (only if you want to run the frontend outside Docker).

```bash
git clone https://github.com/ahmedsaeedalasali-a11y/organizational-knowledge-platform.git
cd organizational-knowledge-platform
cp .env.example .env          # then edit .env and change every password/key
# The app key must not be empty: put a generated key in .env, e.g.
#   APP_KEY=base64:qEbpy49Nw+oywmaU449Wz1VBekYxi8BbJiYJ7R9JUlU=
# (any random 32-byte base64 key works for local development)
cd frontend && npm install && npm run build && cd ..   # builds frontend/dist, which nginx serves
docker compose up -d --build
```

Then open:

- **App (frontend):** http://localhost:3000
- **API health check:** http://localhost:8000/api/health — should return `{"status":"ok"}`
- **MinIO console (files):** http://localhost:9001 — login with the `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` from your `.env` (localhost only)

Stop everything with `docker compose down`. Data (database, uploaded files, search index) is kept in Docker volumes, so it survives a restart.

> **Login:** username only (employee number) — no email anywhere. Seeded accounts for local testing (all with temporary password `ChangeMe1`, must change on first login): `admin` (System Administrator), `1001` (Knowledge Manager), `1002` (Contributor), `1003` (Viewer). See [`backend/README.md`](backend/README.md) for the full list.

To run the frontend on its own (development): `cd frontend && npm install && npm run dev` — it talks to the API at `VITE_API_URL` (default `http://localhost:8000`).

## Repository layout

```
backend/    → Laravel REST API + database (backend team, 2 students)
frontend/   → React + TypeScript app, TailAdmin v2.5.1 shell (frontend team, 2 students)
docs/       → simplified requirements, Term 1 documentation, API contract (docs/api/)
```

Each team works only in its own folder. The API contract both teams agree on lives in [`docs/api/`](docs/api/).

---

## What the project does (simplified requirements)

- **Knowledge Vault** — Word-like WYSIWYG notes (TipTap; Markdown is storage-only and never shown to the user), `[[links]]` + backlinks, tags, 8 built-in templates, smart autosave drafts, versions, undo/redo, trash & recovery, secure export, one-button promotion to a formal document.
- **File Management** — Unified file & folder upload, ClamAV security scanning before availability, Apache Tika text extraction, preview & download, 5 file states (Checking, Available, Archived, Trashed 30 days, Purged), whole-folder archive.
- **Unified Search** — One search (Meilisearch + Apache Tika) across notes, files and managed documents, under strict authorization — never leaking unauthorized content, not even in titles or counts. PostgreSQL is the fallback (titles and tags only).
- **Knowledge Handover** — Ownership transfer from one list: the Knowledge Manager chooses a successor per item or all at once, with a per-item clearance check. No handover package, no approver.
- **Document Lifecycle** — Formal documents only: `Draft → In Review → Approved → Archived`, with a department reviewer pool — the first qualified reviewer to claim the review decides alone.
- **Audit & Activity Logging** — Append-only audit records of change-events only (never reads or ordinary searches), retained 5 years.
- **Knowledge Graph** — Read-only visual view built on demand from existing links, tags and projects (max 100 nodes per view), only authorized nodes shown.
- **Notifications** — 6 in-system notification types only. No email, ever.
- **Reporting & Analytics** — One manager Overview page with 6 cards, exportable to PDF or Excel. Aggregates only, never confidential content.
- **Access control** — 4 base roles (System Administrator, Knowledge Manager, Contributor, Viewer) + 2 grantable capabilities (manage projects; review/approve), department scope, and 3 confidentiality levels: `Public < Internal < Confidential`.
- **Authentication** — Username only (employee number). No email anywhere in the system: no email field, no activation or reset by email, no SMTP. Admin-issued one-time temporary password (valid 7 days), forced change on first login.

Full description: [`docs/01-overview.md`](docs/01-overview.md) · Modules: [`docs/05-modules.md`](docs/05-modules.md) · Roadmap: [`ROADMAP.md`](ROADMAP.md)

## How to work on this project — read this first

**Every team member must read [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`docs/08-team-workflow.md`](docs/08-team-workflow.md) before their first change.**

In short:

1. **Clone** the repository (or **Fork** it, then clone your fork — see `CONTRIBUTING.md` for which one to use).
2. Create a branch from `main`: `feat/<module>-<short-name>`, `fix/<short-name>`, `docs/<short-name>`.
3. Work on your branch only. **Never commit or push directly to `main`.**
4. Push your branch and open a **Pull Request**.
5. The repository owner, **Ahmed Alasali (@AhmedAlasali)**, reviews it. **Only he approves, rejects, or merges a Pull Request — no team member can approve or merge one. You never merge your own Pull Request, and nobody merges directly to `main`.**
6. Update [`PROGRESS.md`](PROGRESS.md) every work day — one dated entry, newest first, with what was actually done.

Supervisors follow the work in this repository and in [`PROGRESS.md`](PROGRESS.md) — almost daily.

## Documentation

| Doc | What it covers |
|---|---|
| [`docs/01-overview.md`](docs/01-overview.md) | Goals, users, scope in / out of v1 |
| [`docs/05-modules.md`](docs/05-modules.md) | The 12 modules & their requirements (simplified edition) |
| [`docs/06-auth-and-authorization.md`](docs/06-auth-and-authorization.md) | Roles, departments, confidentiality |
| [`docs/08-team-workflow.md`](docs/08-team-workflow.md) | Clone, fork, branch, commit, push, Pull Request — step by step |
| [`docs/09-two-team-organization.md`](docs/09-two-team-organization.md) | Two-team organization: backend & frontend teams, API contract, board, labels |
| [`docs/api/README.md`](docs/api/README.md) | API contract rules + [`openapi.yaml`](docs/api/openapi.yaml) (v0.7.0 — all 12 modules implemented) |
| [`docs/api/postman/Local.postman_environment.json`](docs/api/postman/Local.postman_environment.json) | Postman Local environment (username-based test values) |
| [`docs/api/postman/Organizational-Knowledge-Platform.postman_collection.json`](docs/api/postman/Organizational-Knowledge-Platform.postman_collection.json) | Postman collection — all folders are real with tests (99 requests, 166 assertions, 0 failures on the final full Newman run). Run Newman from this folder so the fixture paths resolve |
| [`backend/README.md`](backend/README.md) | Backend team guide (Laravel API + database) |
| [`frontend/README.md`](frontend/README.md) | Frontend team guide (React + TypeScript, TailAdmin v2.5.1) |
| [`docs/glossary.md`](docs/glossary.md) | Terms exactly as defined in the Simplified Requirements |
| [`docs/documentation/README.md`](docs/documentation/README.md) | Term 1 project documentation, Chapters 1–4 (Introduction, Literature Review, Requirements Analysis, Design) — Term 1 complete, Term 2 is implementation. Note: the Term 1 document describes the original v1.0 requirements; the Simplified Requirements govern implementation. |
| [`ROADMAP.md`](ROADMAP.md) | Roadmap: Term 1 (complete), Term 2 (implementation), milestones |
| [`PROGRESS.md`](PROGRESS.md) | Daily progress log for supervisors |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Team rules — read before your first branch |

Source requirements: `docs/requirements/` — keep the approved Simplified Requirements there. Do **not** edit them in place; changes go through a new version.

## License

MIT — see [`LICENSE`](LICENSE).
