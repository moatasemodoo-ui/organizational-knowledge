# 5. Modules

12 modules. Each row names the requirement IDs that define it — implement against those IDs in the Requirements Document, not against this summary.

| # | Module | Requirements | Notes |
|---|---|---|---|
| 1 | User Authentication & Authorization | UA-01 – UA-07, DOA-01, CA-01 | Provisioning, login + lockout, sessions (max 5, 8h idle), roles, department scope, passwords, lifecycle |
| 2 | Knowledge Vault (Markdown Editor) | KV-01 – KV-13 | Notes, editor + preview, drafts/conflicts, `[[links]]`, aliases, tags, templates, versions, trash, file refs, graph link, export, promotion |
| 3 | File Management | FM-01 – FM-07 | Batch upload, validation, metadata, scan-then-available, extraction, preview/download, trash |
| 4 | Search Engine | SE-01 – SE-05 | Unified authorized search, safe index sync, snippets, ranking, filters + pagination |
| 5 | Knowledge Handover | KH-01 – KH-05 | Initiate, eligible content/recipient, atomic approval, notifications + audit, record access |
| 6 | Document Lifecycle Management | DL-01 – DL-06 | Drafts, submit to one reviewer, approve / request changes, revisions + archive, transitions, access |
| 7 | Audit & Activity Logging | AL-01 – AL-05 | Meaningful events, integrity, department-scoped view, CSV export, ≥ 5y retention |
| 8 | Knowledge Graph | KG-01 – KG-04 | Focused read-only graph (focus + direct neighbours), interaction, PNG export |
| 9 | Notifications | NT-01 – NT-04 | 10 event types, header control, authorization, retention |
| 10 | Reporting & Analytics | RP-01 – RP-04 | Aggregate-only reports, authorized scope, CSV export |
| 11 | System Configuration | SC-01 – SC-06 | Org settings, limited branding, templates, notification config, audit retention, departments |
| 12 | Internationalization | I18N-01 – I18N-05 | EN/AR resolution, direction, dates/numbers, safe messages, authored content preserved |

## Suggested build order
Term 1: Module 1 (auth) → Module 3 (upload) → Module 2 basic editor.
Then: Module 4 search → Module 2 full vault → Module 6 lifecycle → Module 5 handover → Modules 7–12.
