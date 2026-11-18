# 1. Overview

> This document summarizes the **Simplified Requirements** (the authority for implementation).
> The original v1.0 requirements are superseded — do not implement them.

## Problem
Institutional knowledge lives in people's heads, scattered files, and chat history. When an employee leaves or a team changes, that knowledge leaves with them.

## Solution
A single-organization platform that captures informal knowledge (Word-like notes, files, source code), formalizes the important parts (managed documents with review), makes everything searchable under strict authorization, and hands responsibility over cleanly when people change. The interface is built for government users with weak computer literacy: plain Arabic, at most 3 steps per task, smart defaults, and teaching inside the screen — no separate training manual.

## Key objectives (from §1.1)
- Unified platform for preserving institutional knowledge
- Archiving for files, folders, projects, images, videos, source code
- Search within text, documents, notes, and metadata
- Word-like WYSIWYG note editing (TipTap) with interconnected notes — Markdown is storage-only and never shown to the user
- Knowledge links between notes, files, projects, people, and procedures
- Smooth handover when employees or teams change

## Target users (§1.2)
IT departments, Project Management Offices, universities / research centres / engineering labs, government entities needing operational continuity, software & engineering companies.

## Scope — in v1 (§1.5.1)
Responsive web only; Knowledge Vault (TipTap editor, 8 built-in templates, smart autosave, versions, undo/redo); unified file/folder upload with 5 file states; unified authorized search (Meilisearch + Apache Tika); platform-managed internal accounts with **username-only login (no email anywhere)**; **4 base roles + 2 capabilities**; department-based access; **3 confidentiality levels**; lightweight projects (association/filter only); handover as ownership transfer; formal document lifecycle with a department reviewer pool; audit logging of change-events only (5-year retention); read-only knowledge graph (max 100 nodes per view); **6 in-system notification types only**; one manager Overview page with 6 cards (PDF/Excel export); one settings page with 5 sections; versioned note templates; bilingual Arabic (RTL, default) / English (LTR).

## Scope — out of v1 (§1.5.2)
Installed non-web clients; any notification channel outside the in-system surface; full GitHub/GitLab integration; video transcription; **AI in any form**; **OCR**; Elasticsearch / OpenSearch; SQL Server; email / SMTP in any form; multi-organization; real-time collaborative editing; template/plugin marketplace; and the other exclusions listed in §1.5.2. **Do not build these in v1 — a PR that adds them will be closed.**

## Success criteria (§1.9)
99.9% uptime in business hours (06:00–22:00); 95% of searches < 2s; 80% adoption in 3 months; 50% of active notes have ≥ 1 link; 95% handovers complete without issues; 90% find relevant results on the first page; zero unauthorized-access / data-loss events; 90% user satisfaction.

## The six user journeys (§15)
All six are equally important in v1 — none may be deferred or cut: (1) new employee onboarding, (2) writing a note, (3) converting a note into an official document, (4) handover when an employee leaves, (5) manager overview, (6) archiving project files and folders.

## Term 2 implementation
Phase 0 scaffold → Phase 1 Access (Module 1) → Phase 2 Content (Module 2 Notes, Module 3 Files) → Phase 3 Workflow (Modules 6 + 5) → Phase 4 Discovery (Modules 4 + 8) → Phase 5 Platform (Modules 7 + 9 + 10 + 11 + 12). See `ROADMAP.md`.
