# Frontend — React + TypeScript

> **Team:** the 2 frontend students. **Owner / lead:** Ahmed Alasali (@AhmedAlasali).
> This folder holds the whole frontend: the React application (Vite + TypeScript).
> The backend team never edits files in here, and the frontend team never edits files in `../backend/`.

## What goes here (added by the frontend team, in later steps)

- React application: `src/` (pages, components, hooks, API client, i18n), `public/`, `index.html`
- The app talks to the backend **only** through the REST API — never directly to the database.
- Tests / lint: run the project's test and lint commands before every Pull Request.

## Rules for this folder

1. **API contract first.** Build each screen against the contract in [`../docs/api/openapi.yaml`](../docs/api/openapi.yaml). If the backend endpoint is not ready yet, build against mock data that follows the contract exactly — never invent a different response shape.
2. **Bilingual from the start.** Every UI string goes through i18n (`en` + `ar`); no hard-coded UI text. Arabic screens are RTL.
3. **No secrets in this folder.** API base URL and other settings come from environment variables (`.env` / `.env.example`), never hard-coded, never committed with real values.
4. **One branch, one slice:** `frontend/<module>-<short-name>`, e.g. `frontend/auth-login`. See [`../CONTRIBUTING.md`](../CONTRIBUTING.md) and [`../docs/08-team-workflow.md`](../docs/08-team-workflow.md).

## Local setup (once the React app is added)

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

## First slice

**Module 1 — Authentication & Authorization** (see [`../docs/05-modules.md`](../docs/05-modules.md) and [`../ROADMAP.md`](../ROADMAP.md)): login / register screens, role-aware navigation, bilingual UI. The matching backend work is in `../backend/` under the same slice name.
