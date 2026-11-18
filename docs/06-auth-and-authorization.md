# 6. Auth & authorization

The security model in one page. Details: DOA-01, CA-01, PR-01, UA-01–UA-07.

## Roles (fixed — UA-04)
System Administrator · Knowledge Manager · Project Manager · Contributor · Reviewer · Viewer.
Permissions are the union of assigned roles; anything not explicitly granted is denied. Roles are never deleted and a user always keeps ≥ 1 role.

## Department scope (DOA-01 / UA-05)
- **Direct assignment** — only that department.
- **Parent scope** — that parent + all active descendants.
- **Retained scope** — read-only history for an archived department the user covered just before archival. Never authorizes creation/modification.
- **Global override** — System Administrator / Knowledge Manager only, within their role permissions, and always audited.
- Every content item has exactly one **Owning Department**, independent of who owns it. No scope → no access, and the failure response reveals nothing.

## Confidentiality (CA-01)
Ordered: `Public < Internal < Confidential < Restricted`. Every non-Archived account has exactly one clearance; every Note/File/Document/Project has exactly one level. Access needs clearance ≥ level. Public still needs authenticated authorization — there is no anonymous access. Lowering a level or a clearance is a validated, audited operation with a 1–500 character reason, and it is rejected if any active assignment would exceed the new clearance.

## Account lifecycle (UA-07)
`Pending → Active → Locked / Disabled → Active / Archived`. Archived accounts keep identity + attribution forever; their username/email are never reused. Archiving a user requires every Active Work item to be reassigned or closed first.

## Passwords & sessions
12–128 chars, adaptive salted hash, single-use 24h activation/reset tokens, 5 failed attempts → 15-minute lock, max 5 sessions, 8h inactivity expiry, password change invalidates other sessions (UA-02/UA-03/UA-06).

## Golden rule
Check **all five** on every request: Active status + role + department scope + lifecycle + confidentiality. If any fails: generic failure, nothing disclosed, nothing changed.
