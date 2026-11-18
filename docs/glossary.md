# Glossary

Copied from the Requirements Document glossary — the definitions there are authoritative.

- **SYSTEM** — the Organizational Knowledge Platform (React frontend, Laravel API, data stores, search, file storage).
- **Organization** — the single institution whose users, departments and knowledge the SYSTEM manages.
- **User Account** — platform-managed identity: unique username + email, roles, departments, one Confidentiality Clearance while non-Archived, optional language preference, Account Status, internal credentials.
- **Department** — org unit with unique identity, primary name, optional parent, status Active/Archived.
- **Owning Department** — the single department responsible for a content item, independent of the user who owns it.
- **Confidentiality Level / Clearance** — Public / Internal / Confidential / Restricted, ordered low → high.
- **Project** — lightweight record (title, responsible user, Owning Department, level, status). Association/filter only.
- **Note** — informal Markdown content, outside the formal document lifecycle. Promotion creates a new Managed Document.
- **Meaningful Version** — immutable snapshot created by an explicit Save Checkpoint, restore, promotion, confirmed conflict resolution, or Tag merge — never by auto-save.
- **Working Draft** — recoverable, user-specific unsynchronized changes; never a Meaningful Version.
- **Managed Document** — formal content with lifecycle Draft / Review / Approved / Archived.
- **Handover** — one source, one recipient, one approver, one Owning Department; Pending Approval / Completed / Rejected.
- **Audit Record** — append-only record for one meaningful security/business event.
- **Notification** — one user-specific in-system web record for one event type; alerts only, grants no access.
- **Knowledge Graph** — read-only view of one authorized Active Note + its directly connected authorized Active Notes.
