# Frontend — Organizational Knowledge Platform

The web frontend of the Organizational Knowledge Platform, built on the
[TailAdmin](https://tailadmin.com/) free React template **v2.5.1**
(React 19 + TypeScript + Tailwind CSS v4 + Vite).

> **Phase 0 — shell only.** This folder contains the application shell:
> layout, sidebar, Arabic-first RTL with an English toggle, and placeholder
> pages. There is **no backend connection, no authentication, and no real
> data yet**. Phase 1 adds login (username-only, admin-provisioned accounts).

## How to run it

```bash
cd frontend
npm install
npm run dev        # development server (Vite)
npm run build      # type-check (tsc) + production build
npm run preview    # serve the production build locally
```

Requires Node.js 20+ and npm.

## Arabic-first RTL

- Arabic is the **default locale** (`src/i18n/routing.ts`:
  `defaultLocale: "ar"`). The page opens in RTL.
- Switch to English from the language dropdown in the header (top bar,
  inside the user menu). The whole layout flips to LTR.
- UI font: **Noto Sans Arabic** (Google Fonts import in `src/index.css`),
  falling back to the template's Outfit font for Latin text.
- UI strings live in `src/messages/ar.json` and `src/messages/en.json`.
  User content is never auto-translated.

## Pages (all placeholders in Phase 0)

Each page is a simple Arabic placeholder in `src/pages/app/` explaining in
plain Arabic what will live there. The sidebar has only these 9 items:

| Route | Arabic label | What will live here |
| --- | --- | --- |
| `/` | الرئيسية (Home) | Welcome summary, recent items, quick links |
| `/my-tasks` | مهامي (My Tasks) | Reviews waiting for me, handovers received, my rejected documents |
| `/notes` | الملاحظات (Notes) | Word-like notes editor with guided templates |
| `/files` | الملفات (Files) | File/folder upload, browsing, archiving |
| `/search` | البحث (Search) | Unified search across notes, files, and documents |
| `/review` | المراجعة (Review) | Department review queue: claim, approve, reject |
| `/handover` | التسليم (Handover) | Ownership transfer when someone leaves |
| `/overview` | نظرة عامة (Overview) | Manager overview: counts, reviews in progress, handovers |
| `/settings` | الإعدادات (Settings) | Organization, departments, content, security, backup |

The Blank page (`/blank`, not in the sidebar) is kept as a layout
reference. Everything else from the TailAdmin demo was removed: the
eCommerce dashboard and its demo data, Calendar, Profile, Auth pages,
Charts, and the "Purchase Plan" sidebar upsell widget.

## UI building blocks (kept from the template)

Reusable components in `src/components/ui/` (buttons, tables, forms,
modals, alerts, badges, inputs, …) plus the demo reference pages under
`src/pages/main/forms/`, `src/pages/main/tables/`, and
`src/pages/others/ui-elements/` (not linked from the sidebar or routes).
Use the components; do not rebuild them.

## Data fetching (ready, not wired yet)

- [`@tanstack/react-query`](https://tanstack.com/query) — server state
  (API data, caching, retries).
- [`axios`](https://axios-http.com/) — HTTP client for the Laravel REST API.

No API client exists yet: the app talks to the backend **only** through
the REST API defined in `../docs/api/openapi.yaml`, and that client is
built in a later phase. The API base URL will come from an environment
variable (`.env` / `.env.example`), never hard-coded.

## Notes

- The template's MIT license is kept as `LICENSE-TAILADMIN.md`.
- `node_modules/` and `dist/` are local build artifacts and are not part
  of the repository.
- No email/SMTP, no AI, no OCR, no Elasticsearch anywhere in this
  frontend — by design, matching the simplified requirements.
