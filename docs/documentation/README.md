# Project Documentation — Organizational Knowledge Platform

> **Term 1 is complete. Term 2 is implementation.**
>
> Term 1 tasks — system analysis, requirements gathering, and system design — are done.
> This document is the Term 1 result. Term 2 tasks are to implement the project and the system:
> build the codebase, implement the Laravel API and React interface, and verify, deploy, and
> evaluate the integrated system.

## The document

| | |
|---|---|
| **File** | [`Organizational-Knowledge-Platform-Documentation.docx`](Organizational-Knowledge-Platform-Documentation.docx) (2.0 MB, 71 pages, ~14,800 words) |
| **University** | Sana'a University — College of Computer and Information Technology |
| **Year** | 2026 |
| **Team** | Mohammed Qassem Abdh Mohsen (24160161) · Ahmed Saeed Mahuioub Alasali (23160122) · Osama Abdulhaq Abdulbaqi Abdulwareth (24160056) · Ibrahim Fayez Ali Ali Nashwan (24164036) · Motasem Abdalalem Ahmed Ali (24160163) |

## Contents — the first four chapters

| Chapter | Title | What it covers |
|---|---|---|
| **1** | **Introduction** | Overview, problem statement, project objectives (10 specific objectives), scope and limitations, methodology and report organization |
| **2** | **Background and Literature Review** | Data / documents / organizational knowledge, organizational memory, retention and transfer, repositories / linked notes / files / formal documents, authorized discovery and governance, bilingual and accessible access, literature synthesis and the gap |
| **3** | **Requirements Analysis and Modeling** | Requirements engineering approach, stakeholders and actors, system boundary and context, functional and quality requirements, cross-cutting rules, role-permission matrix, use-case catalog (UC-01–UC-16), detailed use cases, activity models, traceability and validation |
| **4** | **Project Design** | Design basis and modular-monolith architecture, components, information architecture / UI / bilingual behavior, prototype screen specifications (Figures 4.2–4.14, insertion points — no screenshots yet), REST API and integration design, sequence design, conceptual and logical data design, security / privacy / consistency, deployment and operations, correctness properties and design traceability |

Then **References** (15 sources) and **Appendices A–E**: remaining detailed use cases, complete UML artifact index (PlantUML sources, rendering pending), UI/UX screen acceptance matrix, condensed API / security / transaction / consistency rules, and the correctness-properties and Term 2 evidence plan.

## What this document does NOT claim

As the document itself states, Term 1 is a **traceable design basis, not a claim of completion**:

- No executable application, no completed prototype screenshots, no rendered diagrams, no test results, no benchmarks, no deployment, no security or accessibility assessment, and no recovery exercise are asserted.
- All figures are insertion points / PlantUML sources pending local rendering and review.
- Product choices are **resolved in the Simplified Requirements**: PostgreSQL (only database), Meilisearch + Apache Tika for search, MinIO for file storage, ClamAV for scanning. SQL Server, Elasticsearch / OpenSearch, email / SMTP, AI, and OCR are removed entirely.

## Term 1 → Term 2

| Term | Status | Tasks |
|---|---|---|
| **Term 1** | ✅ **Complete** | System analysis, requirements gathering, system design — this document (Chapters 1–4), the Requirements Document ([`../requirements/requirements-v1.pdf`](../requirements/requirements-v1.pdf)), and this repository's organization and roadmap |
| **Term 2** | ▶️ **In progress** | Implement the project and the system: establish the codebase and environments, implement the Laravel API and React interface, create migrations and background processes, integrate storage / scanning / extraction / search / Notifications, then verify, deploy, and evaluate the integrated system (tests, security review, performance tests, backup and recovery) |

## Note on the Simplified Requirements

This document describes the **original v1.0 requirements**. Implementation follows the **Simplified Requirements** instead (see [`../requirements/`](../requirements/)): 4 base roles + 2 capabilities, 3 confidentiality levels, username-only authentication with no email, TipTap editor with no AI, no OCR, Meilisearch + Apache Tika search, reviewer-pool claim model, handover as ownership transfer, 6 notification types, and the approved fixed numbers. Where this document and the Simplified Requirements disagree, the Simplified Requirements win.

## How to use this document

- **Supervisors / reviewers:** read Chapters 1–4 as the Term 1 deliverable. Figures marked as insertion points and all "pending" items are Term 2 work, not missing content to be filled in silently.
- **Team (Term 2):** implement from Chapter 4, trace every route, field, worker, setting, screen action, and report value back to an approved requirement (Chapter 3). Implementation discoveries require controlled clarification, not silent reinterpretation.
- **Do not edit this file in place for a new version.** A new version of the documentation is a new file + a note in [`../../PROGRESS.md`](../../PROGRESS.md).
