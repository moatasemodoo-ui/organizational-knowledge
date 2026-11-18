# Frontend — React + TypeScript

> **Team:** the 2 frontend students. **Owner / lead:** Ahmed Alasali (@AhmedAlasali).
> This folder holds the whole frontend: the React application (Vite + TypeScript) built on the **TailAdmin v2.5.1** UI shell — React 19 + TypeScript + Tailwind CSS v4, with Arabic RTL and i18n built in. Use the latest TailAdmin free version, not the old v2.3.0 zip (which has no RTL/i18n support).
> The backend team never edits files in here, and the frontend team never edits files in `../backend/`.

## What goes here (added by the frontend team, in later steps)

- React application: `src/` (pages, components, hooks, API client, i18n), `public/`, `index.html`
- Libraries: TailAdmin v2.5.1 (layout, sidebar, tables, forms, modals), React Router 7, TanStack Query (API data), i18next (Arabic default, English toggle), TipTap (Word-like notes editor), Axios (API client), ApexCharts (manager Overview), React Dropzone (file upload)
- The app talks to the backend **only** through the REST API — never directly to the database.
- Tests / lint: run the project's test and lint commands before every Pull Request.

## Rules for this folder

1. **API contract first.** Build each screen against the contract in [`../docs/api/openapi.yaml`](../docs/api/openapi.yaml). If the backend endpoint is not ready yet, build against mock data that follows the contract exactly — never invent a different response shape.
2. **Bilingual from the start.** Every UI string goes through i18n (`en` + `ar`); no hard-coded UI text. **Arabic is the default, RTL**; English flips the whole layout to LTR with one toggle. User content is never auto-translated.
3. **Simple, professional UI.** One screen = one task, at most 3 steps per task, smart defaults (last-used department, Internal confidentiality), plain Arabic with no technical terms in the interface (never show the words "Markdown", "UUID", or service names). Confidentiality colours: Public green, Internal yellow, Confidential red.
4. **No secrets in this folder.** API base URL and other settings come from environment variables (`.env` / `.env.example`), never hard-coded, never committed with real values.
5. **One branch, one slice:** `frontend/<module>-<short-name>`, e.g. `frontend/auth-login`. See [`../CONTRIBUTING.md`](../CONTRIBUTING.md) and [`../docs/08-team-workflow.md`](../docs/08-team-workflow.md).

## Local setup (once the React app is added)

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

## First slice

**Module 1 — Authentication & Authorization** (see [`../docs/05-modules.md`](../docs/05-modules.md) and [`../ROADMAP.md`](../ROADMAP.md)): username-only login screen, first-login forced password change, role-aware navigation, bilingual UI. There is no public registration screen — accounts are provisioned by the administrator. The matching backend work is in `../backend/` under the same slice name.
