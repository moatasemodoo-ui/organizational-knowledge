# 9. Two-team organization — backend & frontend

> Term 2 implementation is done by **two sub-teams in one repository**.
> This document is the organization both teams agreed on. The workflow rules in
> [`CONTRIBUTING.md`](../CONTRIBUTING.md) and [`08-team-workflow.md`](08-team-workflow.md) still apply —
> this file only adds how the two teams work together.

## 1. The teams

| Team | Who | Owns | Folder |
|---|---|---|---|
| **Backend** | 2 students | Laravel REST API + database (migrations, seeders) | [`../backend/`](../backend/) |
| **Frontend** | 2 students | React + TypeScript app (Vite) | [`../frontend/`](../frontend/) |
| **Lead / owner** | Ahmed Alasali (@AhmedAlasali) | API contract, review, and merging — **only he approves, rejects, or merges a Pull Request** | whole repo |

Team members (confirmed by the lead, 2026-11-07; GitHub usernames resolved from the invites):

- Backend: oalsoufi07@gmail.com — GitHub: [@alsoufi42-SWD](https://github.com/alsoufi42-SWD) (display name on GitHub: Sam A. A. A.)
- Backend: **mohammed-qas** (GitHub: [@mohammed-qas](https://github.com/mohammed-qas) — Mohammed Qassem)
- Frontend: ibrahimfaiznashwan@gmail.com — GitHub: [@IbrahimNashwan](https://github.com/IbrahimNashwan)
- Frontend: Moatasem.dev@gmail.com — GitHub: [@moatasemDev](https://github.com/moatasemDev) (Moatasem Abdulalem)

All four were invited as collaborators on 2026-11-07 (pending acceptance). `CODEOWNERS` lists them per folder (see §4).

## 2. One repo, not two

Everything stays in this repository (a monorepo):

```
backend/    → Laravel API + database
frontend/   → React + TypeScript
docs/       → requirements, Term 1 documentation, API contract (docs/api/)
```

Two separate repositories would split the issues, the progress the supervisors watch,
and the API contract — and the frontend would drift from the backend. In one repo,
a backend change and the frontend that uses it stay in the same history.

## 3. How the teams work together — vertical slices

The teams do **not** work in layers ("backend builds everything, then frontend starts").
They work in **vertical slices**: one module at a time, both teams together.

1. **Agree the API contract first** — endpoints, request/response, errors — and write it in [`api/openapi.yaml`](api/openapi.yaml). See [`api/README.md`](api/README.md).
2. **Backend** builds the real endpoints; **frontend** builds the screens against the contract (mock data if the endpoints are not ready yet).
3. Both teams open their PRs for the same slice, link the same Issue, and the owner merges when the slice works end-to-end.

First slice: **Module 1 — Authentication & Authorization** (username-only login, 4 base roles + 2 capabilities, department scope, 3 confidentiality levels).
Then, in ROADMAP order: Phase 2 Content (Module 2 Notes → Module 3 Files) → Phase 3 Workflow → Phase 4 Discovery → Phase 5 Platform.

## 4. Review — by folder, merge by the owner only

GitHub Teams only exist in an Organisation; this repository is under the owner's personal
account, so there are no GitHub Teams here. The same effect comes from `CODEOWNERS`
(`.github/CODEOWNERS`):

- `backend/*` → backend reviewers (once their usernames are known) + owner
- `frontend/*` → frontend reviewers (once their usernames are known) + owner
- everything else → owner

A backend PR should get a comment/review from a backend teammate, a frontend PR from a
frontend teammate — but **a teammate's approval never counts**. Only the owner
(@AhmedAlasali) approves, rejects, or merges any Pull Request, and nobody merges
their own Pull Request. Supervisors have read access only.

## 5. Branches

- `main` — protected, always working. No direct pushes.
- `backend/<module>-<short-name>` — e.g. `backend/auth-login`
- `frontend/<module>-<short-name>` — e.g. `frontend/auth-login`
- `fix/<short-name>`, `docs/<short-name>` — as in `CONTRIBUTING.md`.

No long-lived team branches: a backend branch and a frontend branch that live for weeks
will diverge and the merge will hurt. Short branches, one slice, merge fast.

## 6. Tracking — board, milestone, labels, issues

- **Milestone:** `Term 2 — Implementation`
- **GitHub Projects board:** columns To do / In progress / In review / Done.
- **Labels:** `backend`, `frontend`, `api`, `database`, `ui`, `bug`, `docs`
- **Issues:** one Issue per requirement slice, split into a backend Issue and a frontend
  Issue, linked to each other. Every Pull Request links its Issue and its Requirement IDs.
- **PROGRESS.md:** each team adds a dated entry when work is done — newest first, with
  module, Requirement IDs, files, and PR number. The assistant supervisor follows this
  file almost daily.

## 7. Rules that protect both teams

- The frontend talks to the backend **only** through the REST API — never directly to the database.
- Database changes only through Laravel migrations, never by hand.
- Authorization is revalidated at request time on every endpoint through the one central `can(user, action, item)` check (base role / capability + department + clearance + status) — never trusted from the client or the search index.
- No secrets, `.env`, or real user data in any commit, in either folder.
- UI text is bilingual from the start (`en` + `ar`, RTL for Arabic) — no hard-coded strings.
- Small PRs: one slice, one PR per team. If a PR is too big to review in one sitting, it is too big.

## 8. What can go wrong (and the fix)

| Risk | Fix |
|---|---|
| Frontend waits for backend | API contract first + mock data that follows the contract |
| Contract changes silently | Change `openapi.yaml` first, in an agreed PR, both teams update together |
| Two teams edit the same file | They don't — each team owns its folder; shared files (`docs/api/`, docs) change only by agreement |
| Owner becomes the bottleneck | Keep PRs small and merge quickly; the owner reviews in slice order |
