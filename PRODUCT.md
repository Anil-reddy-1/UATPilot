# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Four roles use one app, and the redesign serves them equally (confirmed):

- **Business users**: non-technical testers working through UAT checklists in a staging build, marking each test passed, blocked or raising an issue.
- **PM / BA**: run several projects at once; upload BRDs, review AI-generated checklists, assign tests, watch progress and chase stakeholders.
- **Business owners**: review the AI sign-off summary and give the final human approval for a release.
- **Admins**: manage users and integrations (Jira, email) and read the audit log.

## Product Purpose

UATPilot turns a Business Requirement Document into a business-readable UAT checklist (Google Gemini), tracks who has tested what, routes business-raised issues into Jira tagged separately from QA defects, sends reminders before deadlines, and produces an auditable sign-off. Success is a release that reaches an approved, traceable sign-off without the PM chasing people by email or spreadsheet.

## Positioning

Every test traces back to the BRD clause it came from, and the business owner, not the tool, makes the final approval. UATPilot coordinates and records; the AI drafts, people decide.

## Operating Context

Work happens per project and per release: project → BRD → checklist (tests, optionally grouped) → issues → sign-off. Testers work inside a staging environment alongside the app under test. PMs track progress across projects daily. Each project has a shared chat thread and in-app notifications. Jira is the system of record for issues; email (Brevo) carries reminders.

## Capabilities and Constraints

- Stack: React + TypeScript + Vite, Tailwind CSS v4, shadcn/ui (Radix), lucide icons, Geist variable font; Express + PostgreSQL backend.
- Roles: `admin`, `pm_ba`, `business_owner`, `business_user`; routing and access are role-based and project-scoped.
- Statuses with fixed meaning: test `pending`, `in_progress`, `completed`, `blocked`, `issue_raised`; issue `open`, `assigned`, `resolved`, `closed`; sign-off `draft`, `ready`, `approved`, `rejected`; issue severity `low` to `critical`.
- Terminology: "BRD", "release", "checklist", "test" (a checklist item), "group", "sign-off".

## Brand Commitments

- The name **UATPilot** stays. The existing indigo palette is not binding; colors are free to change (confirmed).
- The app stays primarily light; dark mode is secondary (confirmed).
- It must not feel toy-like or gamified (no confetti, mascots, badges) and must not look like a generic SaaS template (confirmed).
- Standing preference (chosen 2026-12-02 over three distinctive directions): the **category-standard project-tool look**, executed at the craft level of **Linear, Asana and Jira/Atlassian**. Color lives in status and per-project accents on a white base, with colored stat icons and charts; the sidebar stays light (confirmed).

## Evidence on Hand

- Real dev data: projects "Flow Test App" and "Test", BRDs such as "Customer Login and Password Reset", Jira issue UAT-1.
- Logo/favicon: `frontend/public/favicon.svg`, `frontend/public/icons.svg`.
- No customer logos, testimonials, metrics or benchmarks exist; do not invent them.

## Product Principles

1. Status is the product: at any moment each role should see what is done, what is blocked and what waits on them.
2. Plain business language over QA jargon; a tester should never need to read a BRD to know what to do.
3. Traceability is visible: who did what, when, and from which BRD clause.
4. People decide, the AI drafts; approval moments carry weight and are never automated away.
5. Color carries meaning first; it is used generously but always encodes status, role or area.
