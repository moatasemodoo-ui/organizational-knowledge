# API contract — the agreement between the two teams

> The API contract is the **one thing both teams must agree on before any slice starts**.
> The backend implements it; the frontend builds against it. Neither team changes it alone.
> The contract follows the **Simplified Requirements** (username-only authentication, no email anywhere).

## How it works

1. Before a slice starts, the backend team, the frontend team, and the owner agree the endpoints for that slice: path, method, request body, success response, error responses, and the Requirement IDs (e.g. `UA-02`).
2. The agreement is written in [`openapi.yaml`](openapi.yaml) (OpenAPI 3.1) in this folder.
3. The frontend may build against **mock data that follows the contract exactly** while the backend builds the real endpoints.
4. If the contract must change, the change is agreed first, written in `openapi.yaml` first, and both teams update their work in the same slice — never silently.

## Rules

- The frontend talks to the backend **only** through this API — never directly to the database.
- Every endpoint revalidates authorization at request time through the one central `can(user, action, item)` check: base role / capability + department + clearance + status.
- Responses never leak unauthorized content — not in data, titles, or counts.
- Errors use a consistent shape (see `openapi.yaml`): a machine-readable `code` and a human-readable `message`.
- **Authentication is username-only.** There is no email field on any request or response, no registration endpoint for end users (accounts are provisioned by the administrator), and no activation or password-reset token sent by email.
- API changes that break the contract need a new Pull Request that updates `openapi.yaml` **and** the affected backend and frontend code together, or in two linked PRs in the same slice.

## Testing the contract — Postman

Postman is how both teams **run and test the API**.

- Environment: `postman/Local.postman_environment.json` — `base_url` (`http://localhost:8000/api`), test username, and `token` (filled automatically by Login; stays empty in the repository).
- Collection: `postman/Organizational-Knowledge-Platform.postman_collection.json` — to be added in the Auth slice, covering every endpoint grouped by module, with a test on each request. (Note: an earlier progress entry said the collection was added on 2026-11-07, but it is not in the repository — it still needs to be added.)
- Run order for Module 1: Login (saves the token) → Me → Logout. Password reset is tested via the reset-request endpoint (username + full name + phone), not by email.
- **Rule:** change `openapi.yaml` first, then update the collection to match. Never change the collection alone. New slice, new folder in the collection, in the same slice's Pull Request.

## Current status

`openapi.yaml` currently contains the **Module 1 — Authentication** endpoints as a draft contract for the first slice: admin account provisioning, username-only login, current user, logout, password change, and password-reset requests. It is a draft until the Auth slice is agreed and implemented; the remaining modules are added slice by slice, in ROADMAP order.
