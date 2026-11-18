# Backend — Laravel REST API + Database

> **Team:** the 2 backend students. **Owner / lead:** Ahmed Alasali (@AhmedAlasali).
> This folder holds the whole backend: the Laravel API and the database (migrations + seeders).
> The frontend team never edits files in here, and the backend team never edits files in `../frontend/`.

## What goes here (added by the backend team, in later steps)

- Laravel application: `app/`, `routes/api.php`, `config/`, `database/migrations/`, `database/seeders/`
- API only — no Blade views, no frontend pages. Every feature is exposed as a REST endpoint.
- Tests: `tests/Feature/` and `tests/Unit/` (run `php artisan test` before every Pull Request).

## Rules for this folder

1. **API contract first.** Before building an endpoint, agree it with the frontend team and write it in [`../docs/api/openapi.yaml`](../docs/api/openapi.yaml) — path, method, request, response, error codes. The frontend builds against that contract (with mock data if needed) while you build the real endpoint.
2. **Database changes only through migrations.** Never edit the database by hand, never commit a `.sqlite` file or a database dump. Seed data goes in seeders, never real user data.
3. **Authorization is revalidated at request time** — role + owning department + confidentiality level + document lifecycle — on every endpoint, never trusted from the client or the search index.
4. **No secrets in this folder.** Real `.env` is never committed (see [`.gitignore`](../.gitignore)). Copy `.env.example` to `.env` locally and fill in your own local values.
5. **One branch, one slice:** `backend/<module>-<short-name>`, e.g. `backend/auth-login`. See [`../CONTRIBUTING.md`](../CONTRIBUTING.md) and [`../docs/08-team-workflow.md`](../docs/08-team-workflow.md).

## Local setup (once the Laravel app is added)

```bash
cd backend
cp .env.example .env
composer install
php artisan key:generate
php artisan migrate --seed
php artisan serve
```

## First slice

**Module 1 — Authentication & Authorization** (see [`../docs/05-modules.md`](../docs/05-modules.md) and [`../ROADMAP.md`](../ROADMAP.md)): internal platform-managed accounts, 6 fixed roles, department scope, confidentiality levels. The matching frontend work is in `../frontend/` under the same slice name.
