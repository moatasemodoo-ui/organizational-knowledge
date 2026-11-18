# Glossary

Copied from the Simplified Requirements glossary — the definitions there are authoritative. The original v1.0 glossary is superseded.

- **SYSTEM** — the Organizational Knowledge Platform (React + TypeScript frontend with the TailAdmin v2.5.1 shell, Laravel REST API, PostgreSQL, MinIO, Meilisearch + Apache Tika, ClamAV).
- **Organization** — the single institution whose users, departments and knowledge the SYSTEM manages.
- **User Account** — platform-managed identity: unique username (employee number) + full name + required phone number, one base role, optional capabilities, departments, one Confidentiality Clearance while non-Archived, optional language preference, Account Status, internal credentials. There is no email field.
- **Base Role** — one of System Administrator, Knowledge Manager, Contributor, Viewer. Exactly one per user.
- **Capability** — a grantable extra permission on top of a base role: (1) create/manage projects, (2) review/approve documents and handovers.
- **Temporary Password** — a one-time password issued by the System Administrator, valid 7 days, forced to change on first login, delivered only to the registered phone / verified owner.
- **Department** — org unit with unique identity, primary name, optional parent, status Active/Archived. Membership includes active sub-departments automatically.
- **Last-Used Department** — the department the user worked in most recently, remembered automatically; replaces the admin-assigned Default Department.
- **Owning Department** — the single department responsible for a content item, independent of the user who owns it.
- **Confidentiality Level / Clearance** — Public (green) / Internal (yellow, default) / Confidential (red), ordered low → high. No fourth level.
- **Project** — lightweight record (title, responsible user, Owning Department, level, status). Association/filter only.
- **Note** — informal content, outside the formal document lifecycle, written in the TipTap WYSIWYG editor. Markdown is the internal storage format only and is never shown to the user. Promotion creates a new Managed Document.
- **Working Draft** — a single autosaved draft row per note + user (overwritten, never a new version per autosave); never indexed or audited.
- **Meaningful Version** — immutable snapshot created by an explicit "Save version", promotion, or restore — never by auto-save.
- **Managed Document** — formal content with lifecycle Draft / In Review / Approved / Archived.
- **Reviewer Pool** — every user who may review a document: has the review capability + same department as the document + clearance ≥ document level + is not the author. The first pool member to claim the review decides alone.
- **My Tasks** — the page listing documents awaiting my review, handovers I received, and my rejected documents.
- **Handover** — ownership transfer of a departing user's items to successors, checked per item for department + clearance. No package, no approver.
- **File State** — exactly one of Checking, Available, Archived (read-only, searchable, long-term), Trashed (recoverable for 30 days), or Purged.
- **Business Category** — one of 7 fixed values: report, contract, guide, form, image, code, other.
- **Audit Record** — append-only record for one meaningful change-event (never reads or ordinary searches).
- **Notification** — one user-specific in-system web record for one of the 6 event types; alerts only, grants no access. No email.
- **Knowledge Graph** — read-only visual view of one authorized Active Note + its directly connected authorized Active Notes (max 100 nodes per view).
