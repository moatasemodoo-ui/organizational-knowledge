# 1. Overview

## Problem
Institutional knowledge lives in people's heads, scattered files, and chat history. When an employee leaves or a team changes, that knowledge leaves with them.

## Solution
A single-organization platform that captures informal knowledge (Markdown notes, files, source code), formalizes the important parts (managed documents with review), makes everything searchable under strict authorization, and hands responsibility over cleanly when people change.

## Key objectives (from §1.1)
- Unified platform for preserving institutional knowledge
- Intelligent archiving for files, folders, projects, images, videos, source code
- Intelligent search within text, documents, notes, and metadata
- Obsidian-style Markdown editing with interconnected notes
- Knowledge links between notes, files, projects, people, and procedures
- Smooth handover when employees or teams change

## Target users (§1.2)
IT departments, Project Management Offices, universities / research centres / engineering labs, government entities needing operational continuity, software & engineering companies.

## Scope — in v1 (§1.5.1)
Responsive web only; Knowledge Vault; unified file/folder upload; unified authorized search; platform-managed internal accounts; 6 roles; department-based access; lightweight projects (association/filter only); department-scoped handover; formal document lifecycle; audit logging + CSV export; read-only knowledge graph; in-system notifications for the 10 event types in NT-01; aggregate reporting + CSV; one org-wide settings area; versioned note templates; bilingual EN/AR.

## Scope — out of v1 (§1.5.2)
Installed non-web clients; notification channels outside the in-system surface (except Module 1 credential emails); full GitHub/GitLab integration; video transcription; advanced AI (semantic search, assistant); multi-organization; real-time collaborative editing; template/plugin marketplace; and the other exclusions listed in §1.5.2. **Do not build these in v1 — a PR that adds them will be closed.**

## Success criteria (§1.9)
99.9% uptime in business hours (06:00–22:00); 95% of searches < 2s; 80% adoption in 3 months; 50% of active notes have ≥ 1 link; 95% handovers complete without issues; 90% find relevant results on the first page; zero unauthorized-access / data-loss events; 90% user satisfaction.

## Term 1 implementation (§1.10)
Authentication, File Upload, Basic Editor — then the remaining modules in the order in `05-modules.md`.
