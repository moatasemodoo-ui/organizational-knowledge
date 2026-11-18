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
