---
version: 1
slug: "frontend-src-components-dashboardlayout-tsx"
primary_target: "frontend/src/components/DashboardLayout.tsx"
related_targets: ["frontend/src/index.css","frontend/src/pages"]
---

# App shell and all role screens

Scope: the whole authenticated app (shell, four role dashboards, projects, checklists, issues, sign-offs, admin) plus login/signup. Mode: Operate. Audience: business users, PM/BA, business owners, admins, served equally. Constraints: light-first; no toy-like or gamified devices; no generic-template tells. Quality bar: Linear, Asana, Jira/Atlassian.

## Direction contract

THESIS: UATPilot as a project tool at Linear/Asana/Jira craft: a neutral white workspace where color is information, never decoration. It refuses the incumbent indigo template: gradient accent bars, uppercase eyebrow labels, hover-lift cards and scattered entrance animations.

OWN-WORLD: cool off-white ground, white surfaces with 1px slate borders and a soft low shadow; one confident blue primary. A fixed status set (green passed/approved, blue in progress, amber blocked, red issue/rejected, slate pending, violet awaiting sign-off) and an 8-hue project palette shown as small rounded-square chips beside every project name. Geist, scale 24/16/14/13/12, tabular figures for counts, sentence case everywhere.

STORY: each role opens on what waits on them, reads status by color in under a second, and acts from the same row.

FIRST VIEWPORT: light sidebar (logo mark, nav, project list with chips and unread counts); top bar with breadcrumb and project switcher; page header (24px title, one line of context, primary action right); a row of counts with tinted colored icons; then the work list or table with status pills, project chips and segmented progress bars.

FORM: category standard (standing exit), chosen over the dealt hand; seed:085a91a594e17e6e. Signature move: the segmented status bar, one colored segment per status, used wherever progress appears. Motion: 150ms ease-out on color, background and shadow only; no entrance choreography.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
