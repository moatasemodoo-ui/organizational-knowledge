# Security Policy

## Reporting a vulnerability

Do **not** open a public issue for a security problem.
Tell the project team privately (team lead / supervisor) with:
what you found, where, and how to reproduce it. We will confirm receipt and fix it before disclosing anything.

## Rules that apply to this codebase

- Passwords are stored only as salted hashes (approved adaptive algorithm). Never log or return passwords, hashes, or tokens.
- Every request revalidates: Active account status, role permission, department scope (DOA-01), lifecycle authorization, and confidentiality clearance (CA-01). Authorization failures return a **generic** failure response — never disclose whether the content, department, or user exists.
- Uploaded files stay unavailable until the security scan passes. A failed scan discards the stored object.
- Audit records are append-only, retained ≥ 5 years, and never edited or deleted by application users.
- Secrets live only in `.env` (never committed). Rotate any secret that was ever committed.
- Dependencies: keep the chosen frameworks and services patched; dependency audits are added with the implementation, in a later step.
