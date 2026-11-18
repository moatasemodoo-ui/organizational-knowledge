# 6. Auth & authorization

> The security model in one page, from the **Simplified Requirements**.
> Details: DOA-01, CA-01, PR-01, UA-01–UA-07. The original v1.0 model (6 roles, 4 confidentiality levels, email-based activation/reset) is superseded — do not implement it.

## Roles (UA-04) — 4 base roles + 2 capabilities
Each user has exactly **one base role**: System Administrator · Knowledge Manager · Contributor · Viewer.
Two extra capabilities can be granted on top of a base role (Contributor / Knowledge Manager):
- ☑ can create/manage projects — a Contributor with this capability is a Project Manager.
- ☑ can review/approve documents and handovers — a Contributor/Manager with this capability is a Reviewer.

There is no standalone Project Manager or Reviewer role. A Viewer never receives the review capability alone. Anything not explicitly granted is denied.

## Department scope (DOA-01 / UA-05) — simplified model
- **Membership includes active sub-departments automatically** — belonging to a department includes its active sub-departments.
- **Last-Used Department** — there is no admin-assigned Default Department; the system remembers the last department the user worked in.
- **Archived Department Read Access** — people who had access before a department was archived automatically keep read-only access to its historical content. There is no separately granted Retained Scope.
- **Temporary Department Override** — there is no standing Global Override; a System Administrator / Knowledge Manager can grant a temporary override with a reason, and it is audited.
- Every content item has exactly one **Owning Department**, independent of who owns it. Move/archive blockers are shown in the same screen with guided resolution. No scope → no access, and the failure response reveals nothing.

## Confidentiality (CA-01) — 3 levels
Ordered: `Public 🟢 < Internal 🟡 < Confidential 🔴`. The former Confidential and Restricted levels are merged into Confidential — there is no fourth level.
Every non-Archived account has exactly one clearance; every Note/File/Document/Project has exactly one level. Access needs department membership **AND** clearance ≥ level. Internal is the default for new content. Public still needs authenticated authorization — there is no anonymous access. Outsiders get a generic "not available" message (no title, count, or suggestion); owners/admins get the specific blocker reason.

## Accounts — username only, no email (UA-01 / UA-02 / UA-06)
- Accounts are provisioned by the System Administrator: **username = employee number** (unique), full name, **phone number (required for every user)**, base role, capabilities, department, clearance.
- **There is no email anywhere in the system**: no email field, no activation token by email, no password-reset token by email, no SMTP settings.
- The administrator issues a **one-time temporary password (valid 7 days)**, shown once, delivered only to the registered phone / the verified owner (in person or by private message / SMS) — never to a different number. Forced password change on first login.
- **Password reset (offline):** the user submits a request with username + full name + phone number. All three must match the stored data; a mismatch is rejected with the generic message "the data does not match the account data" (never saying which field). **3 failed reset attempts = 30-minute temporary block; 6 failed attempts = permanent block (Disabled), unlockable only by the administrator in person.** The administrator then issues a new temporary password.
- **Passwords:** minimum **8 characters for everyone, including the System Administrator** (no 12-character rule for anyone), stored with Argon2. 5 failed logins → 15-minute lock. Maximum 5 sessions; password change invalidates other sessions.

## Account lifecycle (UA-07)
`Pending → Active → Locked / Disabled → Active / Archived`. Archived accounts keep identity + attribution forever; their username is never reused. Archiving a user requires every item they own to be handed over first — an account cannot be disabled while the user still owns items.

## Golden rule
One central authorization check, `can(user, action, item)` — base role/capability + department + clearance + status — is applied on **every** request, backend and frontend. If any part fails: generic failure, nothing disclosed, nothing changed.
