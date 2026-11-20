# Frontend — Organizational Knowledge Platform

The web frontend of the Organizational Knowledge Platform, built on the
[TailAdmin](https://tailadmin.com/) free React template **v2.5.1**
(React 19 + TypeScript + Tailwind CSS v4 + Vite).

> **Phase 1 — Access (Module 1) is done (2026-11-19).** Login (username-only) + forced password change, admin Users / Departments / Reset-requests pages, route guards, and the header showing the logged-in user with logout. The API client is `src/services/api.ts` (axios + Sanctum token interceptor), auth state lives in `src/contexts/auth-context.tsx`, data hooks in `src/hooks/use-admin.ts` (React Query). The API base URL comes from `VITE_API_URL` (default `http://localhost:8000/api`).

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

## Pages

Phase 1 (Access) pages are real; the rest are still placeholders in `src/pages/app/` (plain Arabic text explaining what will live there):

| Route | Arabic label | What lives here |
| --- | --- | --- |
| `/login` | تسجيل الدخول | Username + password, lockout message with remaining time, forgot-password request form (username + full name + phone → generic answer) |
| `/change-password` | تغيير كلمة المرور | Forced change screen (temporary password, min 8 characters) |
| `/` | الرئيسية (Home) | Placeholder |
| `/my-tasks` | مهامي (My Tasks) | Placeholder |
| `/notes` | الملاحظات (Notes) | Placeholder |
| `/files` | الملفات (Files) | Placeholder |
| `/search` | البحث (Search) | Placeholder |
| `/review` | المراجعة (Review) | Placeholder |
| `/handover` | التسليم (Handover) | Placeholder |
| `/overview` | نظرة عامة (Overview) | Placeholder |
| `/settings` | الإعدادات (Settings) | Placeholder |
| `/admin/users` | المستخدمون | Admin only: account list, create-account form (temporary password shown ONCE with copy button), issue temporary password, block / unblock |
| `/admin/departments` | الأقسام | Admin / Knowledge Manager: department tree, create, archive (blockers shown in-screen) |
| `/admin/reset-requests` | طلبات استعادة كلمة المرور | Admin only: pending reset requests, approve (issues a temporary password, shown once) / reject |

Routes are guarded: no token → `/login`; a user still on a temporary password sees only `/change-password`; a wrong role sees a "no permission" page. The sidebar shows the admin entries only to the roles that may use them (the API enforces the same rule). There is no "My sessions" page — the 5-session limit is enforced server-side only.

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
