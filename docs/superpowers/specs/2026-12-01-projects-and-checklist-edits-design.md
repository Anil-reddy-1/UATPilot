# Projects, Member-Only Access, Checklist Editing & PM Issue Emails — Design

Date: 2026-12-01
Status: Draft for approval

## 1. Intent and why

UATPilot today has no notion of a client or project. Every BRD, checklist, issue and sign-off is visible to every user of a role, issue emails go to "the BRD uploader, else the oldest pm_ba", and PMs can't add checklist items or tell testers when an item changed under them.

UATPilot is used to run UAT for **client apps**. Each client app is a **project**, and **the PM is whoever created the project**. Client data must not leak across projects, so visibility is **members only**.

This round delivers four things:

1. **Projects** — a client app container; BRDs are grouped per project (and by release inside it).
2. **Member-only access** — testers and business owners see only projects they've been added to.
3. **Checklist item add/edit by PMs**, with the assigned tester re-notified on edits. Also closes a security hole where testers can edit any item field.
4. **Issue-reported email to the project's PM.**

5. **Sign-off integrity fixes** found in the feature audit (`2026-12-01-feature-audit.md` items A1–A5), plus shipping the already-written checklist-groups feature and locking down the AI "enhance issue" endpoint.

Jira webhooks (replacing polling) are explicitly **deferred to a later round**. The rest of the audit is backlog.

## 2. Goals, non-goals, anti-goals

**Goals**
- A PM can create a project, add/remove members, upload BRDs into it, and see its BRDs grouped by release.
- Every API that returns or mutates BRDs, checklists, items, groups, issues, sign-offs, stats or audit logs enforces project membership server-side.
- A PM can add a checklist item to an existing checklist (optionally into a group).
- Editing the substance of an assigned item notifies the tester (in-app + email).
- An issue raised on an item emails the PM of that item's project.
- The sign-off gate can't be bypassed, permanently blocked, or duplicated.

**Non-goals (this round)**
- Jira webhooks; per-project Jira configuration (one global Jira project stays).
- Multiple PMs per project / co-owners.
- Splitting `pm_ba` into separate PM and BA roles.
- Client-organisation entity above projects (a project's "client name" is a free-text field).
- Project archiving (deferred; see §6.4).

**Anti-goals (would be failure even if it "works")**
- Any path where a user who isn't a member (or the PM, or an admin) can read or infer another project's data — including via list endpoints, stats counts, audit logs, notifications, search params, or distinguishable 403-vs-404 responses.
- Testers getting a burst of emails for one editing session.
- Existing data becoming invisible or orphaned after the migration.

## 3. Constraints (from the current codebase)

- Backend: Node/Express, raw SQL via `pg` pool (`backend/src/config/db.js`), migrations via node-pg-migrate (`backend/migrations/0NN_*.js`, next number is **017**).
- Layering: routes → middleware (Joi validation, `authenticate`, `requireRole`) → controller → service → model. Keep it.
- `req.user` has `id` and `role` (DB-backed, Redis-cached for 5 min — cache must not hold membership).
- Notifications go through `notificationService.dispatchNotificationAndEmail` with idempotency keys; emails via Brevo templates in `emailTemplateService` (`EMAIL_TYPES`).
- Ownership chain already exists: `checklist_items → checklists → brds`; `issues → checklist_items`; `signoffs → checklists`; `checklist_groups → checklists`.
- Frontend: React + TS + shadcn/ui, role-based dashboards under `frontend/src/pages/<role>/`.

## 4. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | `project_id` only on `brds`; every other record reaches its project via the existing FK chain. One central access module provides (a) `assertProjectAccess` for single records and (b) a SQL scope fragment every list query uses. | One source of truth, no drift, all rules in one place. Cost: a few extra joins on list queries — negligible at this scale. |
| B | Denormalise `project_id` onto checklists, items, issues, sign-offs. | Simpler queries, but five copies to keep in sync; moving a BRD between projects becomes a multi-table update and a missed copy leaks data. |
| C | Postgres row-level security. | Strongest guarantee, but the app uses one pooled DB role with raw SQL; would need per-request session settings and re-testing every query. Too invasive. |

User picked **A**.

## 5. Decisions made with the user

- A project = a client app. The PM = the user who created it (a `pm_ba`; admins may also create).
- Visibility = **members only**.
- Webhooks last, separately.
- Approach A.
- Sign-off interaction with edits (§6.7): *ready* → any add/edit cancels it back to draft and notifies the business owner(s); *approved* → checklist locked; *rejected* → edits allowed.
- Include audit items A1–A5, groups shipping, and the enhance-endpoint fix in this round.

## 6. Design

### 6.1 Data model (migrations 017–019; 020 for sign-off fixes in §6.7)

**017 `projects`**
- `id uuid pk`, `name text not null`, `client_name text null`, `description text null`
- `pm_id uuid not null references users(id) on delete restrict` — the PM (creator; changeable only by admin)
- `created_by uuid not null references users(id)`, `archived_at timestamptz null`, `created_at`, `updated_at` (+ existing updated_at trigger)
- unique index on `lower(name)` among non-archived projects.

**018 `project_members`**
- `project_id uuid references projects(id) on delete cascade`, `user_id uuid references users(id) on delete cascade`, `added_by uuid references users(id)`, `added_at timestamptz default now()`, PK `(project_id, user_id)`; index on `user_id`.
- Members are `business_user` or `business_owner` (validated in service). The PM is not stored here; access = PM ∪ members ∪ admins.

**019 `brds.project_id`**
- Add `project_id uuid references projects(id) on delete restrict`.
- Data migration *(builder-check call)*: create one **"Unassigned — <uploader display name>"** project per distinct `brds.uploaded_by`, with `pm_id = uploaded_by`, and move each BRD into its uploader's project. Every pm_ba therefore keeps seeing exactly the BRDs they uploaded and can move them out themselves. Members of each such project: every `business_user` assigned to an item or in a checklist group under its BRDs, plus **all existing `business_owner`s** (today they see everything and get every sign-off email; keeping them on avoids stranding a `ready` sign-off). Nobody loses visibility of current work.
- Then `SET NOT NULL`. Index on `project_id`.

### 6.2 Access module — `backend/src/services/projectAccess.js`

Single place for all membership rules:

- `canAccessProject(user, projectId)` → bool. Admin: always. pm_ba: `projects.pm_id = user.id`. Others: row in `project_members`.
- `assertProjectAccess(user, projectId)` → throws **NotFoundError** (404, never 403) when false.
- `assertCanManageProject(user, projectId)` → admin or the project's PM; otherwise 404 if they can't see it, 403 if they can see it but aren't PM.
- Resolvers that walk the FK chain to a project id: `projectIdForBrd`, `projectIdForChecklist`, `projectIdForItem`, `projectIdForGroup`, `projectIdForIssue`, `projectIdForSignoff`.
- `scopeSql(user, brdAlias, paramIndex)` → `{ clause, params }` for list queries, e.g. `b.project_id IN (SELECT id FROM projects WHERE pm_id = $n UNION SELECT project_id FROM project_members WHERE user_id = $n)`; returns `TRUE` for admin.

Every service function that takes an id calls the right resolver + `assertProjectAccess` before doing anything; every list model function accepts the scope clause. Membership is **never cached** in the Redis auth cache.

### 6.3 Endpoints to scope (exhaustive list to work through)

| Area | Endpoints | Rule |
|---|---|---|
| BRDs | `POST /brds` (now requires `project_id`), `GET /brds`, `GET /brds/:id`, `DELETE /brds/:id`, `POST /brds/:id/generate-checklist` | upload/delete/generate: manage; read: access. `GET /brds` accepts `?project_id=` |
| Checklists | `GET /checklists`, `GET /checklists/:id`, `PATCH /checklists/:id`, `GET /checklists/:id/progress` | read: access; patch: manage |
| Items | `PATCH /checklist-items/:id`, `DELETE`, `/assign`, `/status`, `GET /my-items`, new `POST /checklists/:id/items` | see §6.5 |
| Groups | all `/checklist-groups*` routes | read: access; mutate: manage; group users must be project members |
| Issues | `POST/GET /checklist-items/:id/issues`, `GET /issues`, `GET /issues/:id`, retry | read/report: access (tester must also be the assignee, as today) |
| Sign-offs | generate (manage), list/get (access), decide: business_owner **who is a member** | |
| Stats | pm_ba / business_owner / business_user stats | counts only over accessible projects; admin unchanged |
| Audit logs | business_owner views | only entries whose entity resolves to an accessible project; admin unchanged |
| Users | `GET /users` for pm_ba | unchanged (needed to pick members); assignment candidates come from the new members endpoint |

### 6.4 Project APIs (new `project.routes.js`)

- `POST /projects` (pm_ba, admin) — creator becomes `pm_id`.
- `GET /projects` — projects the user can access, with counts (BRDs, open issues, % items complete).
- `GET /projects/:id` — project + BRDs grouped by `release_name`.
- `PATCH /projects/:id` — name/client/description (manage); `pm_id` (admin only).
- *(builder-check call)* **Archiving is deferred** to a later round — its read-only semantics touch every mutating service and the background workers. `archived_at` is still created in the migration (nullable, unused) so it can be added without another schema change; the unique-name index is on `lower(name)` for all projects.
- **Changing PM** (admin) *(builder-check call)*: the old PM loses access immediately and gets an in-app notification; coordinator-facing emails resolve the PM at send time, so pending reminders/escalations automatically go to the new PM. Audit `project.pm_changed`.
- `GET /projects/:id/members`, `POST /projects/:id/members` `{ userIds[] }`, `DELETE /projects/:id/members/:userId` (manage).
- `PATCH /brds/:id/project` `{ project_id }` — move a BRD (must manage **both** source and target). Primary use: emptying "Unassigned".

**Removing a member:** in one transaction, unassign their non-completed items in that project (`assigned_to = NULL`), remove them from that project's checklist groups, cancel their Redis reminders for those items, audit-log it, and send the PM an in-app notification listing the items now unassigned.

All project/member changes are audit-logged (`project.created`, `project.member_added`, …).

**Past notifications** *(builder-check call)*: notifications already delivered stay in the recipient's list (they were legitimate when sent); opening the linked entity goes through normal access checks and 404s if they've since lost access. No retroactive filtering of the notifications table.

### 6.5 Checklist items: add, edit, permissions, re-notify

**Add:** `POST /checklists/:id/items` (manage) body `{ description, sourceAcReference?, dueAt?, groupId?, assignedTo? }`. Uses existing `checklistModel.createChecklistItem`. `assignedTo` must be a project member; if given, sends the existing assignment notification. Sign-off interaction follows §6.7 (cancels a *ready* sign-off; 409 if *approved*). Audit `checklist_item.created`.

**Edit permissions (security fix):** `PATCH /checklist-items/:id` becomes **manage-only** (PM/admin). Allowed fields: `description`, `sourceAcReference`, `dueAt`, `groupId`. `status`, `comment`, `evidenceUrl` are removed from this schema — those only go through `PATCH /checklist-items/:id/status`, which already enforces assignee-only + state transitions. `assignedTo` is removed too — `/assign` is the only path (it notifies and validates membership).

**Re-notify on edit:**
- Substantive fields: `description`, `sourceAcReference`, `dueAt`. Changing only `groupId` does not notify.
- If the item has an assignee and a substantive field actually changed (compare old vs new): create an in-app notification immediately, and enqueue an email of new type `EMAIL_TYPES.CHECKLIST_ITEM_UPDATED` showing old → new per field, edited-by, and a link to the item.
- **Debounce:** emails are coalesced per (item, assignee) over a **5-minute window** via a Redis key; the email sent at window end contains the net diff (first old value → last new value). If Redis is down, send immediately (no coalescing) rather than drop.
- **Retest:** if the item was `completed`, set it back to `pending`, clear `completed_at`, re-schedule its reminder if `dueAt` is set, and say so in the email. Items in `issue_raised` keep their status.
- Unassigned items: no notification.
- Audit `checklist_item.updated` with `{ changed: { field: { from, to } } }` (today only field names are logged).

### 6.6 Issue-reported email → project PM

`notifyIssueReported` (and the other coordinator-facing workflows: assignment confirmation, urgent escalation to coordinator, Jira failure alerts) resolve recipients as **the project's PM**. Fallback when the PM's user record is missing or has no email: all admins. Remove the "earliest pm_ba in the system" fallback in `resolveCoordinators`. Similarly, `resolveBusinessOwners` for sign-off-ready emails becomes **business_owner members of the project** (fallback: admins + PM if none).

### 6.7 Sign-off integrity

Sign-off statuses today: `draft | ready | approved | rejected`.

**Checklist lock rules** — one guard, `assertChecklistEditable(checklistId)`, used by item add/edit/delete/assign, group mutations, tester status updates, and issue reporting:
- Latest sign-off **approved** → checklist status set to `archived` at approval time; every mutation above returns **409** "Checklist is signed off". (New changes = new UAT cycle: upload a revised BRD / generate a new checklist.)
- Latest sign-off **ready** → a PM add/edit/delete/assign, a tester reopening an item, or a new issue **cancels** it: status → `draft` (sign-off record kept for audit, with `cancelled_reason`), business-owner members get an in-app + email notice ("Sign-off for <checklist> was withdrawn because <PM> edited item X / <tester> raised an issue"). Audit `signoff.cancelled`.
- **rejected** or none → edits allowed.

**Fixes (audit A1–A5):**
- **A1** In `syncIssueStatusFromJira`, drop the unconditional revert to `in_progress`; only revert (and send the retest email) via `handleIssueResolution` when the item has **no other open issues**.
- **A2** Manual issue triage: `PATCH /issues/:id/status` (project PM or admin) to `resolved | closed` with required `resolution_note` (new nullable column, migration 020). Runs the same resolution path as Jira sync. If the issue has a Jira key, the note is posted as a Jira comment (best effort). Schedule `retryFailedJiraSyncs` every 30 min in the existing issue monitor; add a "Retry Jira" button on issues with failed sync (PM/admin).
- **A3** `approveOrRejectSignoff` re-runs the readiness check (all items completed, no open issues) before **approving**; if it fails → 409 and the sign-off is cancelled to `draft` as above.
- **A4** At most one non-terminal sign-off per checklist: `generateSignoffSummary` returns the existing `draft`/`ready` one instead of creating another (partial unique index on `signoffs(checklist_id) WHERE status IN ('draft','ready')`, migration 020). Auto-generate fires when the last item completes **unless a `ready`/`approved` sign-off already exists** (so it fires again after a rejection or cancellation). UI disables "Generate sign-off" while one is `ready`.
- **A5** Approval sets checklist status `archived` (lock above).

### 6.8 Other fixes included

- **Checklist groups:** mount `checklistGroup.routes.js` in `index.js`, scope it per §6.3, render `ChecklistGroupCard` in ChecklistReview. Group users must be project members.
- **`POST /issues/enhance`:** restrict to `business_user | pm_ba | admin` and apply the Gemini rate limiter.

### 6.9 Frontend

- **Projects page** (pm_ba, admin; read-only list for others): cards with name, client, PM, counts. "New project" dialog.
- **Project detail:** BRDs grouped by release, upload BRD (project preselected), Members tab (add from user picker filtered to business_user/business_owner; remove with confirmation showing items that will be unassigned), settings (rename, archive; admin: change PM).
- **BRD upload** gains a required project select.
- **"Unassigned — …" projects** show a banner prompting the PM to move BRDs; each BRD row gets a "Move to project…" action.
- **ChecklistReview:** "Add item" button (inline form, optional group); assignee dropdown lists project members only; edit form no longer offers status.
- **Navbar:** project switcher/filter for pm_ba and business_owner dashboards; business_user's "My items" grouped by project.
- **Notifications page:** new "Item updated" type renders the diff.

### 6.10 Testing

- Unit: `projectAccess` matrix (admin / PM of project / PM of other project / member / non-member × each role).
- Integration, one per scoped endpoint: a user from project B gets **404** for project A's resource and doesn't see it in lists/counts.
- Item edit: tester calling `PATCH /checklist-items/:id` → 403; PM edit of assigned item → in-app notification + one coalesced email after multiple edits; completed item reverts to pending.
- Member removal unassigns items and notifies PM.
- Issue report emails the project PM, not another pm_ba.
- Sign-off: edit while *ready* cancels it and notifies owners; any mutation after *approved* → 409; approving with a new open issue → 409; two generate calls → one sign-off; auto-generate fires again after rejection.
- Issues: resolving 1 of 2 open issues keeps the item `issue_raised`; manual triage resolves an issue with failed Jira sync and unblocks sign-off.
- Groups endpoints respond (no longer 404) and are project-scoped; `/issues/enhance` rejects business_owner and is rate-limited.
- Migration test: each BRD lands in its uploader's "Unassigned — …" project; uploaders, existing assignees and business owners retain access.

## 7. Left to the builder

- Exact SQL shape of scope clauses and whether to pass scope via a helper or per-model param.
- Debounce mechanism detail (Redis key + delayed job vs piggy-backing the existing reminder worker), as long as the 5-minute coalescing and Redis-down behaviour hold.
- UI layout details within existing shadcn components.
- Brevo template id env var naming for the new email type (follow `BREVO_TEMPLATE_*` convention, with the existing inline-HTML fallback).
- Order of work, provided the access module + migrations land before endpoint scoping.
