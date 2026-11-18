# Roadmap — Organizational Knowledge Platform

> This is the plan, not the code. Implementation folders and code are added later, in later steps, by the team itself — following [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Principles

- **Single organization only** (v1). No multi-organization, no external notification channels, no real-time collaborative editing, no advanced AI / semantic search in v1.
- **Authorization is revalidated at request time**, against the source — never trusted from the search index alone.
- **Notes are informal** (no formal lifecycle). **Managed Documents are formal**: `Draft → Review → Approved → Archived`.
- **Audit records are append-only**, retained ≥ 5 years.
- **Bilingual from the start**: English (LTR) and Arabic (RTL).

## Term 1 — Foundation ✅ COMPLETE

Term 1 tasks — **system analysis, requirements gathering, and system design** — are complete.

The Term 1 deliverable is the project documentation: [`docs/documentation/Organizational-Knowledge-Platform-Documentation.docx`](docs/documentation/Organizational-Knowledge-Platform-Documentation.docx) (71 pages) — Chapter 1 Introduction, Chapter 2 Background and Literature Review, Chapter 3 Requirements Analysis and Modeling, Chapter 4 Project Design, plus References and Appendices A–E — together with the Requirements Document ([`docs/requirements/requirements-v1.pdf`](docs/requirements/requirements-v1.pdf)) and this repository's organization and roadmap.

Nothing is merged to `main` without a Pull Request + review (see [`CONTRIBUTING.md`](CONTRIBUTING.md)).

## Term 2 — Implementation ▶️ IN PROGRESS

Term 2 tasks are to **implement the project and the system**: establish the codebase and environments, implement the Laravel API and React interface, create migrations and background processes, integrate storage / scanning / extraction / search / credential email / Notifications, then verify, deploy, and evaluate the integrated system.

First implementation slice, per the Requirements Document (§1.10):

1. **Module 1 — User Authentication & Authorization**
   - Internal platform-managed accounts only; 6 fixed roles; department scope; confidentiality levels `Public < Internal < Confidential < Restricted`.
2. **Module 3 — File Upload** (basic)
   - Unified upload, scan-before-available, text extraction, preview / download.
3. **Module 2 — Basic Editor** (Knowledge Vault, basic)
   - Obsidian-style Markdown, `[[links]]`, tags, drafts.

Then the remaining modules, in requirement order:

4. **Module 2 — Knowledge Vault** (full: versions, conflict workflow, trash 30 days, export, promotion to Managed Document)
5. **Module 4 — Search Engine** (unified, authorized, safe snippets)
6. **Module 5 — Knowledge Handover** (department-scoped, atomic transfer)
7. **Module 6 — Document Lifecycle Management** (formal lifecycle, one designated reviewer)
8. **Module 7 — Audit & Activity Logging** (append-only, 5-year retention)
9. **Module 8 — Knowledge Graph** (read-only, PNG export)
10. **Module 9 — Notifications** (in-system only)
11. **Module 10 — Reporting & Analytics** (read-only aggregates, CSV)
12. **Module 11 — System Configuration**
13. **Module 12 — Internationalization** (EN/AR, saved preference, organization time zone)

## Term 2 organization — two teams

Term 2 is implemented by two sub-teams in one repository (see [`docs/09-two-team-organization.md`](docs/09-two-team-organization.md)):

- **Backend team (2 students)** — Laravel REST API + database, in `backend/`.
- **Frontend team (2 students)** — React + TypeScript, in `frontend/`.
- **Lead / owner (Ahmed Alasali)** — API contract, review, and merging (only he approves, rejects, or merges a Pull Request).

Work is done in vertical slices: both teams work on the same module at the same time, against the API contract in `docs/api/openapi.yaml`. First slice: Module 1 Authentication.

## Milestones (GitHub)

- **Term 1 — Complete** — analysis, requirements gathering, system design (documentation merged as PR #2).
- **Term 2 — Implementation** — Module 1 Authentication, Module 3 File Upload (basic), Module 2 Basic Editor (basic), then Vault (full), Search, Handover, Lifecycle, Audit, Graph, Notifications, Reporting, Configuration, i18n.

Labels used on GitHub: `backend`, `frontend`, `api`, `database`, `ui`, `bug`, `docs`. One Issue per requirement slice, split into a backend Issue and a frontend Issue, tracked on the GitHub Projects board.

## How progress is tracked

- GitHub Issues (one per requirement slice) + GitHub Projects board.
- [`PROGRESS.md`](PROGRESS.md) — one dated entry per work day, newest first, for the supervisors to follow almost daily.
- Pull Requests link their Issue and Requirement ID(s).
