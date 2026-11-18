# Security Policy

## Reporting a vulnerability

Do **not** open a public issue for a security problem.
Tell the project team privately (team lead / supervisor) with:
what you found, where, and how to reproduce it. We will confirm receipt and fix it before disclosing anything.

## Rules that apply to this codebase

- Passwords are stored only as Argon2 hashes. Never log or return passwords, hashes, or tokens.
- Minimum password length is **8 characters for everyone, including the System Administrator** (no 12-character rule for anyone).
- Every request revalidates: Active account status, role permission, department scope (DOA-01), lifecycle authorization, and confidentiality clearance (CA-01). Authorization failures return a **generic** failure response — never disclose whether the content, department, or user exists.
- Uploaded files stay unavailable until the security scan passes. A failed scan discards the stored object.
- Audit records are append-only, retained ≥ 5 years, and never edited or deleted by application users.
- Secrets live only in `.env` (never committed). Rotate any secret that was ever committed.
- Dependencies: keep the chosen frameworks and services patched; dependency audits are added with the implementation, in a later step.

## Fixed security numbers (Simplified Requirements, §17)

- One-time temporary password validity: **7 days**; forced change on first login.
- Failed logins: **5 attempts → 15-minute lock**.
- Failed password-reset requests: **3 attempts → 30-minute block; 6 attempts → permanent block (Disabled), administrator-only unlock**. A reset request needs username + full name + phone number, all matching the stored data.
- Maximum concurrent sessions: **5**.
- Authentication is **username-only (employee number)**. There is no email anywhere in the system: no email field, no activation or reset by email, no SMTP.
