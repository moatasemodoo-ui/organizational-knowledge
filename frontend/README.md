# Frontend — Organizational Knowledge Platform

The web frontend of the Organizational Knowledge Platform, built on the
[TailAdmin](https://tailadmin.com/) free React template **v2.5.1**
(React 19 + TypeScript + Tailwind CSS v4 + Vite).

> **Phase 4 — Discovery (Modules 4 + 8) is done (2026-11-20).** The header search box now works on every page (submit → `/search?q=…`). The Search page is real: type chips, department/project/tag/date filters, results with safely-rendered highlighted snippets, confidentiality chips, the scanned-file note, a degraded-mode notice when the API answers `degraded: true`, empty-state guidance, and pagination. The Knowledge Graph page (`/graph`, vis-network) renders the authorized neighbourhood of a focus item — linked from every search result and from the note/document pages ("عرض في الخريطة") — with depth 1/2, click-to-refocus, colour by type, and the 100-node cap notice. API client: `src/services/discovery.ts`, hooks: `src/hooks/use-discovery.ts`, strings under the `search` and `graph` namespaces in both message files. (The author filter exists in the API; the page has no author picker because regular users have no user directory to pick from.)
>
> **Phase 3 — Workflow (Modules 6 + 5) is done (2026-11-20).** Documents list (state colour chips: grey draft, orange in review, green approved, blue archived) + document detail (server-computed plain-language status banner, version lineage v1/v2, TipTap content — editable only for my drafts — and the state/role actions: submit, claim, approve, reject with a required reason, return-to-queue, new version, archive), the Review queue page, a real My Tasks page (review queue with waiting days / handovers received / my rejected documents with reasons), the Handover page (Admin / Knowledge Manager: departing picker, suggested successors first, "apply to all" + per-item recipient, live green/red preview from the dry-run endpoint, execute with a results summary), and the one-button "تحويل إلى وثيقة رسمية" on the Notes list (explainer confirm dialog; on success it opens the new document). API client: `src/services/workflow.ts`, hooks: `src/hooks/use-workflow.ts`, strings under the `workflow` namespace in both message files.
>
> **Phase 2 — Content (Modules 2 + 3) is done (2026-11-20).** Notes list + TipTap editor (Arabic labelled toolbar, 100-step undo, smart autosave with a status indicator, rule-based format assistant, version history with restore/compare, export), Templates page (suggest for everyone; manage for Admin / Knowledge Manager), and the Files page (folder tree, drag-drop + whole-folder upload with per-file progress and a same-name conflict dialog, state badges, trash view, preview). Frontend unit tests: `npm test` (vitest, 20 tests — the format-assistant rules and the template-structure conversion).
>
> **Phase 1 — Access (Module 1) is done (2026-11-19).** Login (username-only) + forced password change, admin Users / Departments / Reset-requests pages, route guards, and the header showing the logged-in user with logout. The API client is `src/services/api.ts` (axios + Sanctum token interceptor), auth state lives in `src/contexts/auth-context.tsx`, data hooks in `src/hooks/use-admin.ts` (React Query). The API base URL comes from `VITE_API_URL` (default `http://localhost:8000/api`).

## How to run it

```bash
cd frontend
npm install
npm run dev        # development server (Vite)
npm run build      # type-check (tsc) + production build
npm test           # unit tests (vitest) — format-assistant rules etc.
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

All pages are real (Phases 1–5 complete):

| Route | Arabic label | What lives here |
| --- | --- | --- |
| `/login` | تسجيل الدخول | Username + password, lockout message with remaining time, forgot-password request form (username + full name + phone → generic answer) |
| `/change-password` | تغيير كلمة المرور | Forced change screen (temporary password, min 8 characters) |
| `/` | الرئيسية (Home) | Real: greeting, the six journey entry cards (visibility from `GET /home`), pending-count cards (review queue / unread notifications / my rejected), my recent notes |
| `/notifications` | الإشعارات (Notifications) | Real: my notifications with mark read / mark all read and click-through to the related item, plus my mute-preference toggles (review + handover are mandatory — toggles disabled). The header bell polls the same API every 30 s with an unread badge |
| `/my-tasks` | مهامي (My Tasks) | Real: three sections from `GET /my-tasks` — documents waiting for my review (with waiting-age badges), my rejected documents with the reviewer's reason, items I received via handover |
| `/notes` | الملاحظات (Notes) | Real: list with filters (search, department, project, mine), trash view, create from template (picker → field form); my notes with a saved version carry the one-button "تحويل إلى وثيقة رسمية" (explainer confirm → creates the document already in review and opens it) |
| `/notes/new` | ملاحظة جديدة | Create form (title, department, project, confidentiality, tags) with in-screen title-conflict suggestion |
| `/notes/:id` | محرر الملاحظة | TipTap editor: Arabic labelled toolbar, undo/redo (100 steps), link-to-note / web-link / table / image dialogs, paste-from-Word cleaned, smart autosave (instant local save, sync after 10 s pause / every 30 s / on blur) with status indicator, format-assistant panel (15 rules, one-click تطبيق), save-version, version history (restore + compare), export PDF / text file |
| `/files` | الملفات (Files) | Real: folder tree (view-only — stated on the page), drag-drop + whole-folder upload with per-file progress, same-name conflict dialog (replace / keep both / cancel), state badges, 7 categories, whole-folder archive (Admin / KM), trash view (restore / delete for good), preview for images/PDF/text |
| `/admin/templates` | القوالب | Everyone: template list + suggest-a-template form. Admin / Knowledge Manager: create/edit template definitions (fields + structure text), retire, suggestions list |
| `/search` | البحث (Search) | Real: unified authorized search — query box (also fed by the header search box on every page), type chips, department / project / tag / date filters, highlighted snippets (rendered safely, never raw HTML), confidentiality chip, scanned-file note, degraded-mode notice, empty-state guidance, pagination, "view in knowledge map" per result |
| `/graph` | خريطة المعرفة (Knowledge Graph) | Real: vis-network graph around a focus item (from search results or the note/document pages), colour by type, depth 1/2 toggle, click a node to refocus, truncated notice at the 100-node cap |
| `/documents` | المستندات (Documents) | Real: official documents with state colour chips and filters (status, department, mine, search) |
| `/documents/:id` | المستند (Document) | Status banner (plain language from the server), version lineage, TipTap content (editable only while my draft), lifecycle actions per state + role (submit / claim / approve / reject with reason / return to queue / new version / archive) |
| `/review` | المراجعة (Review) | Real: the shared department review queue for eligible reviewers — claim button, waiting days, claimed-by-me section via the document page |
| `/handover` | التسليم (Handover) | Admin / Knowledge Manager only: departing-employee picker, suggested successors (who can receive the most), one successor for all + per-item override, live green/red preview (blocked items show the reason), execute with a transferred/blocked summary and the guided next steps |
| `/overview` | نظرة عامة (Overview) | Admin / Knowledge Manager: the six manager cards from `GET /overview` with in-place lists (titles the manager may not view render as "غير متاح") and PDF / Excel export buttons |
| `/settings` | الإعدادات (Settings) | Admin only: the five sections — Organization (name, default language, logo upload), Departments (summary + links to the Departments/Templates pages), Content (max file size, trash days), Security (password minimum, login lockout, reset rule, max sessions), Backup (list, create, restore behind a confirm dialog, delete) |
| `/admin/audit` | سجل التدقيق (Audit) | Admin / Knowledge Manager: filter bar (action, item type, actor, date range), the change-event table, CSV export with the same filters |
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

- **Display preferences (Module 12):** `src/lib/format.ts` + `PreferencesProvider` — dates render Gregorian or Hijri (Intl islamic calendar) and numbers Western or Eastern Arabic digits (٠-٩) per the signed-in user's preferences (`GET /auth/me` carries them; the two selects live in the header user menu and save via `PUT /me/preferences`). Applied across home, notes, my-tasks, search, overview, audit, notifications and the header bell.
- The template's MIT license is kept as `LICENSE-TAILADMIN.md`.
- `node_modules/` and `dist/` are local build artifacts and are not part
  of the repository.
- No email/SMTP, no AI, no OCR, no Elasticsearch anywhere in this
  frontend — by design, matching the simplified requirements.
