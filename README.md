# Organizational Knowledge Platform

> A single-organization platform to capture, organize, and preserve institutional knowledge — so expertise does not leave with the people who hold it.

**منصة لتوثيق الخبرات المؤسسية** — منصة لمنظمة واحدة لتوثيق المعرفة المؤسسية وحفظها وتنظيمها، حتى لا تضيع الخبرة عند مغادرة الموظفين أو تغيير الفرق.

| | |
|---|---|
| **University** | Sana'a University — Faculty of Computer & Information Technology, Computer Science |
| **Project** | Graduation Project (Team of 5) |
| **Repository** | Private — [AhmedAlasali/organizational-knowledge-platform](https://github.com/AhmedAlasali/organizational-knowledge-platform) |
| **Status** | Term 1 complete (analysis, requirements, design — see [`docs/documentation/`](docs/documentation/)). Term 2 in progress: implementation, organized in two teams — backend (Laravel API + database) and frontend (React), see [`docs/09-two-team-organization.md`](docs/09-two-team-organization.md). Implementation code is added slice by slice, starting with Module 1 Authentication |
| **Proposed stack** | React (TypeScript) · Laravel (REST API) · PostgreSQL · Elasticsearch / OpenSearch |
| **Languages** | English (LTR) · العربية (RTL) |

> **Important — what this repository is, and what it is not:**
> This repository contains the project description, the roadmap, the team instructions, and the repository settings — plus the two-team setup for Term 2: the `backend/` and `frontend/` folders (with team guides, no app code yet) and the API contract in `docs/api/`.
> There is **no implementation code yet** — no Laravel app, no React app. The team writes the code itself, slice by slice, following the workflow in [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`docs/09-two-team-organization.md`](docs/09-two-team-organization.md).

## Repository layout

```
backend/    → Laravel REST API + database (backend team, 2 students)
frontend/   → React + TypeScript app (frontend team, 2 students)
docs/       → requirements, Term 1 documentation, API contract (docs/api/)
```

Each team works only in its own folder. The API contract both teams agree on lives in [`docs/api/`](docs/api/).

---

## What the project does

- **Knowledge Vault** — Obsidian-style Markdown notes, `[[links]]` + backlinks, tags, templates, drafts, versions, trash & recovery, secure export, promotion to formal documents.
- **File Management** — Unified file & folder upload, security scanning before availability, text extraction, preview & download.
- **Unified Search** — One search across notes, files and managed documents, under strict authorization — never leaking unauthorized content, not even in titles or counts.
- **Knowledge Handover** — Department-scoped, one source → one recipient → one approver, atomic responsibility transfer.
- **Document Lifecycle** — Formal documents only: `Draft → Review → Approved → Archived`, with one designated reviewer.
- **Audit & Activity Logging** — Append-only audit records, retained ≥ 5 years.
- **Knowledge Graph** — Read-only graph of one note and its directly connected authorized notes.
- **Notifications** — In-system web notifications only (email is limited to account activation + password reset).
- **Reporting & Analytics** — Read-only aggregate reports, no individual productivity measures.
- **Access control** — 6 fixed roles, department scope, and 4 confidentiality levels: `Public < Internal < Confidential < Restricted`.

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
| [`docs/05-modules.md`](docs/05-modules.md) | The 12 modules & their requirements |
| [`docs/06-auth-and-authorization.md`](docs/06-auth-and-authorization.md) | Roles, departments, confidentiality |
| [`docs/08-team-workflow.md`](docs/08-team-workflow.md) | Clone, fork, branch, commit, push, Pull Request — step by step |
| [`docs/09-two-team-organization.md`](docs/09-two-team-organization.md) | Two-team organization: backend & frontend teams, API contract, board, labels |
| [`docs/api/README.md`](docs/api/README.md) | API contract rules + [`openapi.yaml`](docs/api/openapi.yaml) (Module 1 Auth draft) |
| [`docs/api/postman/README.md`](docs/api/postman/README.md) | Postman — API documentation & testing (collection + Local environment) |
| [`backend/README.md`](backend/README.md) | Backend team guide (Laravel API + database) |
| [`frontend/README.md`](frontend/README.md) | Frontend team guide (React + TypeScript) |
| [`docs/glossary.md`](docs/glossary.md) | Terms exactly as defined in the Requirements Document |
| [`docs/documentation/README.md`](docs/documentation/README.md) | Term 1 project documentation, Chapters 1–4 (Introduction, Literature Review, Requirements Analysis, Design) — Term 1 complete, Term 2 is implementation |
| [`ROADMAP.md`](ROADMAP.md) | Roadmap: Term 1 (complete), Term 2 (implementation), milestones |
| [`PROGRESS.md`](PROGRESS.md) | Daily progress log for supervisors |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Team rules — read before your first branch |

Source requirements: `docs/requirements/` — keep the approved Requirements Document there. Do **not** edit it in place; changes go through a new version.

## License

MIT — see [`LICENSE`](LICENSE).
