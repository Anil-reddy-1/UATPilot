# UATPilot Feature & Gap Audit — 2026-12-01

Excludes items already planned (projects + member-only access, checklist add/edit + re-notify, issue email to project PM, tester-edit security fix, Jira webhooks). Line numbers approximate. Items marked ✔ were spot-checked by hand.

## A. Bugs & security gaps (most severe first)

1. ✔ **One resolved issue reopens an item that still has other open issues** — `issueService.js` ~308 sets the item to `in_progress` on any resolution; `handleIssueResolution` then bails because status is no longer `issue_raised`, so the "other open issues" check never runs. Tester gets a retest email and can complete the item with an issue still open.
2. **Open issue with failed Jira sync can never be closed → sign-off blocked forever** — no manual issue-status endpoint; `retryFailedJiraSyncs` is never scheduled; the admin retry endpoint has no UI.
3. ✔ **Business owner can approve a stale sign-off** — `approveOrRejectSignoff` only checks `status === 'ready'`, doesn't re-check "all items complete, no open issues".
4. **Duplicate sign-offs** — manual generate doesn't check for an existing sign-off while auto-generate fires on last item completion; button stays enabled → second Gemini call, two approvable sign-offs. After a rejection, auto-generate never fires again.
5. **Approval locks nothing** — checklist stays `active`; items can be reopened and issues raised after approval. `archived` status never set.
6. **Checklist status validation broken** — Joi accepts `completed` (not in DB enum → 500), rejects `archived`; no transition rules. PM/admin `PATCH /checklist-items/:id` can set any status, bypassing the state machine, `completedAt` and auto-signoff.
7. **Testers see/act on draft items** — assignment (and email) allowed while checklist is draft; `/my-items` doesn't filter by checklist status; status updates don't check checklist state.
8. **Deleting a BRD cascades away approved sign-offs and issues** — no guard; file unlinked before DB delete.
9. **User deletion** — Redis auth cache not invalidated (5-min window); Firebase account remains so user is silently recreated as `business_user`; users with BRDs/issues can't be deleted (RESTRICT → 409).
10. **Global rate limit probably shared by everyone** (unverified) — 300 req/15 min per IP and `trust proxy` not set; behind nginx all users share one IP.
11. ✔ **`POST /issues/enhance` has no role check or Gemini rate limit** — any signed-up user can burn Gemini quota.
12. **Reminders** only fire for `pending` items (not `in_progress`) and exclude overdue items — no overdue escalation.
13. Minor: `cors()` allows any origin; public `/health` leaks integration config/errors; notifications `limit` unbounded; double "generate checklist" can create two checklists.

## B. Half-built / missing vs PRD

- ✔ **Checklist groups never shipped** — `checklistGroup.routes.js` is not mounted in `index.js`; `ChecklistGroupCard.tsx` unused. All group endpoints 404.
- FR-004: no "skipped" status, no progress by user/release, evidence is URL only, comment overwritten on each status change.
- FR-005: no release/UAT deadline — only manual per-item `due_at`.
- FR-006: no issue attachments; testers can't see their issues or Jira status (API exists, no UI).
- FR-011: business-owner audit viewer page exists but isn't routed.
- Dead/duplicate code: `IssuesTabEnhanced.tsx`, two identical unused `AuditLogViewer.tsx`, `pm-ba/SignoffReview.tsx` is a copy of the owner's.
- Admin: user management only edits roles; no failed-sync queue / Jira retry UI.

## C. UX gaps per role

- **PM**: "BRDs"/"Issues" nav links go to dashboard; "View checklist" opens the list not the checklist; readiness check ignores open issues (then 409); no notifications page; `alert()` errors; assignee picker capped at 100.
- **Tester**: "My Tasks" duplicates Dashboard; no draft/release context; no issue history/Jira links; can't comment without changing status.
- **Business owner**: duplicate "Progress Overview"; no notifications page, audit trail or issue list; can't export approved sign-off.
- **Admin**: no visibility of failed Jira syncs or email sends.

## D. Suggested new features

| # | Feature | Value | Size |
|---|---|---|---|
| 1 | Retest cycles / UAT rounds | "Resolved" means verified; pass/fail per round | M |
| 2 | Evidence & attachment upload (items + issues, forwarded to Jira) | Trustworthy audit evidence | M |
| 3 | Release UAT window (start / end / freeze) | Drives reminders, overdue escalation, locking | M |
| 4 | Sign-off PDF/CSV export with immutable snapshot | Compliance artefact | M |
| 5 | Comment threads with @mentions | Replaces side-channel email | M |
| 6 | Bulk actions + ship existing groups feature | Faster PM workflow | S |
| 7 | Manual issue triage (resolve / won't fix / duplicate) | Unblocks sign-off when Jira is down/unused | S |
| 8 | Per-tester / per-release analytics | FR-004 reporting | M |
| 9 | Slack/Teams + daily PM digest | Less email noise | M |
| 10 | Global search & filters | Find anything fast | S |
| 11 | Re-generate / diff checklist on BRD revision | Handles changing requirements | L |
