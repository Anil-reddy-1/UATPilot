# Projects, Member Access, Checklist Editing & Sign-off Integrity — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add client-app projects with members-only visibility, PM add/edit of checklist items with tester re-notification, issue emails to the project PM, sign-off integrity fixes, shipped checklist groups, and Cloudinary storage for BRD files.

**Architecture:** `project_id` lives only on `brds`; every other record reaches its project through the existing FK chain. A single `projectAccess` service owns all membership rules (single-record asserts + a SQL scope fragment for list queries) and a single `checklistLock` service owns sign-off/lock rules. Existing layering (routes → Joi middleware → controller → service → model, raw SQL via `pg`) is kept.

**Tech Stack:** Node 20 / Express 5, PostgreSQL 15 (node-pg-migrate), Redis 7, Jest + supertest (backend); React + TS + Vite + shadcn/ui + Vitest (frontend); Brevo email; Cloudinary (new dep `cloudinary`).

**Spec:** `docs/superpowers/specs/2026-12-01-projects-and-checklist-edits-design.md` (and `2026-12-01-feature-audit.md` for A1–A5). Section refs below (§) point into the spec.

## Global Constraints

- New migrations are numbered **017–020**, in `backend/migrations/`, node-pg-migrate style matching existing files.
- Unauthorized access to another project's resource returns **404** (`NotFoundError`), never 403. 403 only when the user can see the project but lacks manage rights.
- Access = admin ∪ project PM (`projects.pm_id`) ∪ `project_members`. Members may only be `business_user` or `business_owner`.
- Project membership is **never** cached in Redis (the auth session cache keeps holding only user identity/role).
- Item-update email coalescing window: **5 minutes** per (item, assignee). Redis down → send immediately.
- Substantive item fields (trigger re-notify): `description`, `sourceAcReference`, `dueAt`. `groupId`-only change does not notify.
- Sign-off lock: latest sign-off `approved` → mutations 409 "Checklist is signed off"; `ready` → mutation cancels it to `draft`; `rejected`/none → allowed.
- At most one sign-off in status `draft` or `ready` per checklist.
- Secrets only via env: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (already in `backend/.env`, gitignored). Never hardcode.
- Every new state change writes an audit log via `auditLogModel.createAuditLog`.
- Notifications always go through `notificationService.dispatchNotificationAndEmail` with an idempotency key.

## Review Focus

1. **A user who is a member of project A and B, removed from A** — must immediately lose A (no cache), keep B, and their A items get unassigned. Test in Task 4.
2. **Moving a BRD between projects** while it has assigned items whose assignee isn't a member of the target — those items must be unassigned (otherwise a non-member keeps a foothold). Test in Task 4.
3. **Query-string filters that name another project** (`GET /brds?project_id=<other>`, `GET /issues?checklist_item_id=<other's>`) must return empty, not data. Test in Tasks 5 and 9.
4. **PM edits an item twice within the window, reverting the first change** (net diff empty) — no email should be sent. Test in Task 11.
5. **Concurrent "generate sign-off" requests** (button double-click + auto-generate) — exactly one sign-off row. Test in Task 6 (relies on the partial unique index; service must catch `23505` and return the existing row).

---

## File Structure

**Backend — create**
- `src/app.js` — Express app (routes, middleware), no `listen`, no workers.
- `src/models/projectModel.js` — projects + members SQL.
- `src/services/projectAccess.js` — all membership rules (§6.2).
- `src/services/projectService.js` — project CRUD, members, PM change, BRD move (§6.4).
- `src/services/checklistLock.js` — sign-off lock/cancel rules (§6.7).
- `src/services/itemUpdateNotifier.js` — diff + debounce + flush for item-updated emails (§6.5).
- `src/services/fileStorageService.js` — Cloudinary/local BRD file storage.
- `src/controller/projectController.js`, `src/routes/project.routes.js`, `src/middleware/projectValidation.js`.
- `migrations/017_create-projects-table.js`, `018_create-project-members-table.js`, `019_add-project-id-to-brds.js`, `020_signoff-integrity.js`.
- `test/helpers/db.js`, `test/helpers/auth.js`, `test/helpers/fixtures.js`, `test/globalSetup.js`.
- Tests listed per task.

**Backend — modify**
- `src/index.js` (becomes thin: require app, listen, start workers), `jest.config.js`, `test/setup.js`.
- Services/models/controllers/routes for brds, checklists, groups, issues, signoffs, stats, audit logs, notifications, emailTemplateService, issueMonitorService.

**Frontend — create**
- `src/pages/pm-ba/ProjectsList.tsx`, `src/pages/pm-ba/ProjectDetail.tsx`, `src/components/ProjectMembersPanel.tsx`, `src/components/AddChecklistItemForm.tsx`, `src/components/MoveBrdDialog.tsx`.

**Frontend — modify**
- `src/utils/api.ts`, `src/App.tsx`, `src/components/DashboardLayout.tsx`, `src/pages/pm-ba/Dashboard.tsx` (BRD upload), `src/pages/pm-ba/ChecklistReview.tsx`, `src/pages/business-user/Dashboard.tsx`, `src/pages/business-user/Notifications.tsx`, sign-off pages.

---

### Task 1: Working integration-test harness

The existing `test/integration/brdWorkflow.test.js` fails (19 tests) because it mocks `auth` while the code calls `getAuth()`, and `src/index.js` calls `listen` on require. Fix the harness first; every later task depends on it.

**Files:**
- Create: `src/app.js`, `test/helpers/db.js`, `test/helpers/auth.js`, `test/helpers/fixtures.js`, `test/globalSetup.js`, `test/integration/harness.test.js`
- Modify: `src/index.js`, `jest.config.js`, `test/setup.js`, `test/integration/brdWorkflow.test.js`

**Interfaces:**
- Produces:
  - `require('../src/app')` → Express app (no side effects beyond route wiring).
  - `test/helpers/db.js`: `resetDb(): Promise<void>` (TRUNCATE all app tables `RESTART IDENTITY CASCADE`, keep `pgmigrations`), `pool`.
  - `test/helpers/auth.js`: `mockAuth()` — call at top of a test file **before** requiring app; does `jest.mock('../../src/config/firebase', …)` so `getAuth().verifyIdToken(token)` resolves `{ uid: token.slice(4) }` for tokens shaped `tok-<firebaseUid>`; also mocks `redisService.getSession → null`, `cacheSession → undefined`, `scheduleReminder/cancelReminder → undefined`, and in-memory `setItemUpdatePending/popDueItemUpdates` (Task 11). `bearer(user): string` → `'Bearer tok-' + user.firebase_uid`.
  - `test/helpers/fixtures.js`:
    - `createUser(role, overrides?) → user row` (unique firebase_uid/email per call)
    - `createProject({ pm, members = [], name? }) → project row` (Task 2 onward)
    - `createBrdChain({ project, uploader, itemCount = 2, assignee = null, checklistStatus = 'active' }) → { brd, checklist, items }` (inserts directly via SQL)
    - `createIssue({ item, reporter, status = 'open', jiraIssueKey = null, jiraSyncStatus = 'success' }) → issue row`
    - `createSignoff({ checklist, status = 'ready' }) → signoff row`

- [ ] **Step 1: Create test database**

Run: `docker compose exec -T db createdb -U postgres uatpilot_test`
Expected: no output (or "already exists").

- [ ] **Step 2: Write `test/integration/harness.test.js`**

```js
const { mockAuth, bearer } = require('../helpers/auth'); mockAuth();
const request = require('supertest');
const app = require('../../src/app');
const { resetDb } = require('../helpers/db');
const { createUser } = require('../helpers/fixtures');

beforeEach(resetDb);
test('authenticated GET /api/users/me returns db user', async () => {
  const u = await createUser('pm_ba');
  const res = await request(app).get('/api/users/me').set('Authorization', bearer(u));
  expect(res.status).toBe(200);
  expect(res.body.data.id ?? res.body.data.user.id).toBe(u.id);
});
test('missing token → 401', async () => {
  expect((await request(app).get('/api/users/me')).status).toBe(401);
});
```

- [ ] **Step 3: Run and verify it fails**

Run: `npx jest test/integration/harness.test.js`
Expected: FAIL — `Cannot find module '../../src/app'`.

- [ ] **Step 4: Implement**

- Move everything in `src/index.js` except `app.listen(...)` and worker startup into `src/app.js` (`module.exports = app`). `src/index.js` = `const app = require('./app'); app.listen(...)` + existing Redis/worker startup.
- `test/globalSetup.js`: require `TEST_DATABASE_URL` (throw a clear error if unset), set `DATABASE_URL` to it, run `node scripts/migrate.js up` via `execSync`.
- `test/setup.js`: add `process.env.DATABASE_URL = process.env.TEST_DATABASE_URL`.
- `jest.config.js`: add `globalSetup: '<rootDir>/test/globalSetup.js'`, `maxWorkers: 1` for integration (simplest: `--runInBand` in the `test:integration` script).
- Rewrite `brdWorkflow.test.js` to use the helpers (drop its own firebase/redis mocks). It will need `project_id` after Task 5 — leave a `// project_id added in Task 5` note and keep it passing now.
- Add to `backend/.env.example`: `TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/uatpilot_test`.

- [ ] **Step 5: Run full suite**

Run: `TEST_DATABASE_URL=postgresql://postgres:<DB_PASS>@localhost:5432/uatpilot_test npx jest --runInBand`
Expected: all suites PASS (previously 19 failures).

- [ ] **Step 6: Commit**

```bash
git add src/app.js src/index.js jest.config.js test/ .env.example package.json
git commit -m "test: working integration harness (app/server split, test db, auth+fixtures helpers)"
```

---

### Task 2: Migrations 017–020

**Files:**
- Create: `migrations/017_create-projects-table.js`, `018_create-project-members-table.js`, `019_add-project-id-to-brds.js`, `020_signoff-integrity.js`
- Test: `test/integration/migrations.test.js`
- Modify: `test/helpers/fixtures.js` (`createProject`, `createBrdChain` sets `project_id`)

**Interfaces:**
- Produces tables/columns used by every later task:
  - `projects(id, name, client_name, description, pm_id, created_by, archived_at, created_at, updated_at)`; unique index `projects_name_lower_uniq` on `lower(name)`; `updated_at` trigger (reuse function from migration 009).
  - `project_members(project_id, user_id, added_by, added_at)` PK `(project_id, user_id)`, index on `user_id`.
  - `brds.project_id uuid NOT NULL references projects(id) on delete restrict`, indexed.
  - `issues.resolution_note text null`; `signoffs.cancelled_reason text null`; partial unique index `signoffs_one_open_per_checklist` on `signoffs(checklist_id) WHERE status IN ('draft','ready')`.

- [ ] **Step 1: Write the migration-data test**

`migrations.test.js` runs `migrate down 4` on the test DB, seeds (via raw SQL): pm1, pm2, bo1, bu1, bu2; BRD-A uploaded by pm1 with one item assigned to bu1; BRD-B uploaded by pm2 with a group containing bu2. Then `migrate up`, and asserts:

```js
expect(projects).toHaveLength(2);
expect(projectOf(brdA)).toMatchObject({ pm_id: pm1.id, name: 'Unassigned — PM One' });
expect(projectOf(brdB).pm_id).toBe(pm2.id);
expect(membersOf(projectOf(brdA))).toEqual(expect.arrayContaining([bu1.id, bo1.id]));
expect(membersOf(projectOf(brdA))).not.toContain(bu2.id);
expect(membersOf(projectOf(brdB))).toEqual(expect.arrayContaining([bu2.id, bo1.id]));
// NOT NULL enforced
await expect(pool.query("INSERT INTO brds(... project_id) VALUES (... NULL)")).rejects.toThrow();
// partial unique index
await createSignoff({ checklist, status: 'ready' });
await expect(createSignoff({ checklist, status: 'draft' })).rejects.toMatchObject({ code: '23505' });
```

- [ ] **Step 2: Run, verify FAIL** — `npx jest test/integration/migrations.test.js --runInBand` → fails (migrations missing).

- [ ] **Step 3: Implement the four migrations**

019 data step, in SQL within `pgm.sql`: for each distinct `brds.uploaded_by`, insert project `name = 'Unassigned — ' || coalesce(u.display_name, u.email)`, `pm_id = created_by = uploaded_by`; if two uploaders share a display name, append ` (email)` to keep the unique index happy. Update brds; insert members: business_users who are `assigned_to` on items of the project's BRDs or in `checklist_group_users` of their groups, plus every `business_owner` into every such project (`ON CONFLICT DO NOTHING`). Then `ALTER COLUMN project_id SET NOT NULL`. `down` drops the column/tables/index.

Note: if a pre-existing DB already has two `ready`/`draft` sign-offs for one checklist, 020 must first set all but the newest to `status = 'rejected'`, `cancelled_reason = 'deduplicated by migration 020'` before creating the index.

- [ ] **Step 4: Run, verify PASS**; also run `npm run migrate:up` against the local dev DB → succeeds.

- [ ] **Step 5: Commit** — `git commit -m "feat(db): projects, members, brds.project_id, signoff integrity columns"`

---

### Task 3: `projectAccess` service + `projectModel`

**Files:**
- Create: `src/models/projectModel.js`, `src/services/projectAccess.js`
- Test: `test/integration/projectAccess.test.js`

**Interfaces:**
- Consumes: Task 2 schema.
- Produces (`projectAccess.js`):
  - `canAccessProject(user: {id, role}, projectId: string): Promise<boolean>`
  - `assertProjectAccess(user, projectId): Promise<void>` — throws `NotFoundError('Project not found')`
  - `assertCanManageProject(user, projectId): Promise<void>` — 404 if not accessible; `ForbiddenError` if accessible but not PM/admin
  - Resolvers, each `(id: string) => Promise<string|null>` (project id, null if record missing): `projectIdForBrd`, `projectIdForChecklist`, `projectIdForItem`, `projectIdForGroup`, `projectIdForIssue`, `projectIdForSignoff`
  - `assertAccessVia(resolverName: string, id: string, user, { manage = false } = {}): Promise<string>` — resolves, 404s if null, asserts; returns projectId. (This is what services call.)
  - `scopeSql(user, brdAlias: string, nextParamIndex: number): { clause: string, params: any[] }` — admin → `{ clause: 'TRUE', params: [] }`; otherwise `${brdAlias}.project_id IN (SELECT id FROM projects WHERE pm_id = $n UNION SELECT project_id FROM project_members WHERE user_id = $n)` with `params: [user.id]`.
- Produces (`projectModel.js`): `createProject`, `findProjectById`, `findProjectsForUser(user, { includeCounts })`, `updateProject`, `listMembers(projectId)`, `addMembers(projectId, userIds, addedBy)`, `removeMember(projectId, userId)`, `isMember(projectId, userId)`. Rows mapped to camelCase like other models.

- [ ] **Step 1: Write the access matrix test**

```js
// users: admin, pmA (PM of A), pmB (PM of B), buA (member A), boA (member A), buOut
test.each([
  ['admin', true, true], ['pmA', true, true], ['pmB', false, false],
  ['buA', true, false], ['boA', true, false], ['buOut', false, false],
])('%s → access %s, manage %s', async (who, access, manage) => {
  expect(await canAccessProject(u[who], projA.id)).toBe(access);
  const p = assertCanManageProject(u[who], projA.id);
  manage ? await expect(p).resolves.toBeUndefined()
         : await expect(p).rejects.toMatchObject({ statusCode: access ? 403 : 404 });
});
test('resolvers walk the chain', async () => { /* item, issue, group, signoff → projA.id; unknown uuid → null */ });
test('scopeSql filters brds', async () => {
  const { clause, params } = scopeSql(u.buA, 'b', 1);
  const r = await pool.query(`SELECT b.id FROM brds b WHERE ${clause}`, params);
  expect(r.rows.map(x => x.id)).toEqual([brdA.id]);
});
```

- [ ] **Step 2: Run, verify FAIL.**
- [ ] **Step 3: Implement** both files.
- [ ] **Step 4: Run, verify PASS.**
- [ ] **Step 5: Commit** — `feat: projectAccess service and project model`

---

### Task 4: Project APIs, members, PM change, BRD move

**Files:**
- Create: `src/services/projectService.js`, `src/controller/projectController.js`, `src/routes/project.routes.js`, `src/middleware/projectValidation.js`
- Modify: `src/app.js` (mount `/api/v1/projects`; BRD move route in `brd.routes.js`)
- Test: `test/integration/projects.test.js`

**Interfaces:**
- Consumes: Task 3.
- Produces endpoints (§6.4): `POST /api/v1/projects` `{ name, client_name?, description? }`; `GET /api/v1/projects`; `GET /api/v1/projects/:id` (includes `brdsByRelease: { [releaseName]: Brd[] }`); `PATCH /api/v1/projects/:id` (`pm_id` admin-only, else 403); `GET|POST /api/v1/projects/:id/members` (`{ userIds: string[] }`); `DELETE /api/v1/projects/:id/members/:userId`; `PATCH /api/v1/brds/:id/project` `{ project_id }`.
- Produces service: `projectService.removeMember(projectId, userId, actor) → { unassignedItemIds: string[] }`, `projectService.moveBrd(brdId, targetProjectId, actor) → { unassignedItemIds }`, `projectService.changePm(projectId, newPmId, actor)`.
- New notification type constant `PROJECT_MEMBER_REMOVED` and `PROJECT_PM_CHANGED` (in-app only; no email template needed — pass a flag to skip email or add a minimal inline template, builder's choice).

- [ ] **Step 1: Write tests**

```js
test('pm_ba creates project and becomes PM; business_user cannot create', ...);   // 201 + pm_id; 403
test('GET /projects lists only accessible projects with counts', ...);
test('outsider GET /projects/:id → 404', ...);
test('add members rejects pm_ba/admin users with 400', ...);
test('remove member unassigns their non-completed items in that project only, removes group membership, notifies PM', async () => {
  // buA assigned item1 (pending), item2 (completed) in projA; item3 in projB
  // expect item1.assigned_to null, item2 unchanged, item3 unchanged; cancelReminder called for item1;
  // notifications row for pmA of type project_member_removed; buA now 404 on projA, 200 on projB
});
test('admin changes PM: old PM loses access and is notified; pm_ba cannot change pm_id (403)', ...);
test('move BRD requires manage on both projects; unassigns items whose assignee is not a target member', ...); // Review Focus #2
test('duplicate project name (case-insensitive) → 409', ...);
```

- [ ] **Step 2: Run, verify FAIL.**
- [ ] **Step 3: Implement.** Member removal and BRD move each run in one transaction (`pool.connect()` → `BEGIN/COMMIT`); notifications and reminder cancellation after commit. Map unique-violation `23505` → `ConflictError`.
- [ ] **Step 4: Run, verify PASS.**
- [ ] **Step 5: Commit** — `feat: project APIs with membership management`

---

### Task 5: Scope BRD endpoints; upload requires `project_id`

**Files:**
- Modify: `src/services/brdService.js`, `src/models/brdModel.js` (`findAllBrds` takes `scope` + `projectId` filter), `src/controller/brdController.js`, `src/middleware/brdValidation.js`, `src/services/checklistService.js` (`generateChecklistFromBrd` asserts manage), `test/integration/brdWorkflow.test.js`
- Test: `test/integration/brdScope.test.js`

**Interfaces:**
- Consumes: `assertAccessVia`, `scopeSql`.
- Produces: `POST /brds` requires `project_id` (uuid) in multipart body; `GET /brds?project_id=`; all BRD service functions take `user` (object) instead of bare ids where they didn't already.

- [ ] **Step 1: Tests**

```js
test('upload without project_id → 400; into project user does not manage → 404/403', ...);
test('GET /brds returns only accessible BRDs; ?project_id=<other> → empty list', ...); // Review Focus #3
test('GET/DELETE /brds/:id and generate-checklist by outsider → 404', ...);
test('member business_owner can GET; cannot DELETE (403)', ...);
```

- [ ] **Step 2: FAIL. Step 3: Implement. Step 4: PASS** (also `brdWorkflow.test.js` updated to create a project and pass `project_id`).
- [ ] **Step 5: Commit** — `feat: project-scoped BRD endpoints`

---

### Task 6: `checklistLock` + sign-off integrity (A3, A4, A5) + sign-off scoping

**Files:**
- Create: `src/services/checklistLock.js`
- Modify: `src/services/signoffService.js`, `src/models/signoffModel.js`, `src/controller/signoffController.js`, `src/services/checklistService.js` (`checkAndAutoGenerateSignoff`), `src/services/notificationService.js` (new `notifySignoffCancelled`), `src/services/emailTemplateService.js` (`EMAIL_TYPES.SIGNOFF_CANCELLED`)
- Test: `test/integration/signoffIntegrity.test.js`

**Interfaces:**
- Produces (`checklistLock.js`):
  - `assertChecklistEditable(checklistId: string, { actor, reason }: { actor: User, reason: string }): Promise<void>` — latest sign-off `approved` → `ConflictError('Checklist is signed off')`; `ready` → calls `cancelSignoff`; otherwise no-op.
  - `cancelSignoff(signoffId, { actor, reason }): Promise<void>` — status → `draft`, `cancelled_reason = reason`, audit `signoff.cancelled`, `notifySignoffCancelled` to business_owner members (fallback admins + PM).
- `reason` strings used by callers (exact): `` `${actor.name} edited item "${desc}"` ``, `` `${actor.name} added an item` ``, `` `${actor.name} deleted an item` ``, `` `${actor.name} reassigned an item` ``, `` `${actor.name} reopened an item` ``, `` `${actor.name} raised an issue` ``.
- `signoffService.generateSignoffSummary(checklistId, user)` → returns existing `draft`/`ready` sign-off if present (no Gemini call); on `23505` re-select and return existing.
- `approveOrRejectSignoff`: before **approve**, re-run `validateChecklistReadyForSignoff`; on failure `cancelSignoff(..., reason: 'Checklist changed since sign-off was generated')` then throw `ConflictError`. On approve, set checklist status `archived`. Decider must be a business_owner **member** (`assertAccessVia('projectIdForSignoff', ...)`).
- `checkAndAutoGenerateSignoff`: skip only if a `ready` or `approved` sign-off exists.

- [ ] **Step 1: Tests**

```js
test('assertChecklistEditable: approved → 409; ready → signoff becomes draft with reason + owners notified; rejected → ok', ...);
test('approve when a new open issue exists → 409 and signoff cancelled to draft', ...);
test('approve sets checklist status archived', ...);
test('two concurrent generate calls → one signoff row, gemini called once', async () => {
  await Promise.all([gen(), gen()]);                                     // Review Focus #5
  expect(rowsFor(checklist)).toHaveLength(1);
});
test('after rejection, completing last item auto-generates a new signoff', ...);
test('business_owner not in project cannot see or decide signoff (404)', ...);
test('GET /signoffs lists only accessible projects', ...);
```

- [ ] **Step 2: FAIL. Step 3: Implement. Step 4: PASS.**
- [ ] **Step 5: Commit** — `fix: sign-off integrity (lock, re-check on approve, single open signoff)`

---

### Task 7: Checklists & items — scoping, permission fix, add item

**Files:**
- Modify: `src/services/checklistService.js`, `src/models/checklistModel.js` (`findAllChecklists`, `countChecklists`, `findMyChecklistItems` accept scope; `findMyChecklistItems` excludes checklists in `draft`), `src/controller/checklistController.js`, `src/routes/checklist.routes.js`, `src/middleware/checklistValidation.js`
- Test: `test/integration/checklistItems.test.js`

**Interfaces:**
- Consumes: `assertAccessVia`, `scopeSql`, `assertChecklistEditable`.
- Produces:
  - `POST /api/v1/checklists/:id/items` (pm_ba, admin; manage) body `{ description (1–1000), sourceAcReference? (≤255), dueAt? (ISO), groupId? (uuid, must belong to checklist), assignedTo? (uuid, must be member) }` → 201 item.
  - `PATCH /api/v1/checklist-items/:id` → roles `pm_ba, admin` only; schema allows **only** `description, sourceAcReference, dueAt, groupId`.
  - `checklistService.updateChecklistItem(itemId, fields, user) → { item, changed: { [field]: { from, to } } }` — Task 11 consumes `changed`.
  - `PATCH /checklists/:id` schema: status `valid('draft','active')` only, and `active → draft` rejected (audit A6).
  - `assignChecklistItem` rejects non-members (400) and draft checklists (409 "Activate the checklist before assigning").
  - Lock checks: add/edit/delete/assign call `assertChecklistEditable` with the reasons from Task 6; `updateChecklistItemStatus` calls it only when moving **out of** `completed`.

- [ ] **Step 1: Tests**

```js
test('business_user PATCH /checklist-items/:id → 403', ...);
test('PM PATCH with status field → 400 (unknown key)', ...);
test('PM adds item with group + member assignee → 201; non-member assignee → 400', ...);
test('outsider GET /checklists/:id, /progress, PATCH item → 404', ...);
test('GET /checklists and /my-items only return accessible, non-draft (my-items) data', ...);
test('updateChecklistItem returns changed map with from/to for substantive fields only', ...);
test('add/edit on approved checklist → 409', ...);
```

- [ ] **Step 2: FAIL. Step 3: Implement. Step 4: PASS.**
- [ ] **Step 5: Commit** — `feat: add checklist items; PM-only edits; scoped checklist endpoints`

---

### Task 8: Ship checklist groups (mount + scope)

**Files:**
- Modify: `src/app.js` (mount `checklistGroup.routes.js` at `/api/v1`), `src/services/checklistGroupService.js`, `src/models/checklistGroupModel.js` as needed
- Test: `test/integration/checklistGroups.test.js`

**Interfaces:**
- Consumes: `assertAccessVia('projectIdForGroup' | 'projectIdForChecklist', …)`, `assertChecklistEditable`.
- Produces: existing group endpoints (paths unchanged, listed in `checklistGroup.routes.js`) live and scoped; read = access, mutate = manage; `assign-user` / `bulk-assign` reject non-members (400).

- [ ] **Step 1: Tests** — `POST /checklists/:id/groups` 201 for PM; outsider 404 on every group route; assign non-member → 400; `bulk-assign` sends assignment notifications only to members.
- [ ] **Step 2: FAIL (404 today). Step 3: Implement. Step 4: PASS.**
- [ ] **Step 5: Commit** — `feat: enable project-scoped checklist groups`

---

### Task 9: Issues — scoping, A1, A2, enhance fix, retry scheduling

**Files:**
- Modify: `src/services/issueService.js`, `src/models/issueModel.js` (`findIssues` accepts scope), `src/controller/issueController.js`, `src/routes/issue.routes.js`, `src/middleware/issueValidation.js`, `src/services/issueMonitorService.js`, `src/services/jiraService.js` (add `addJiraComment(issueKey, body)`)
- Test: `test/integration/issues.test.js`, extend `test/unit/stateTransition.test.js` if useful

**Interfaces:**
- Consumes: `assertAccessVia`, `scopeSql`, `assertChecklistEditable`.
- Produces:
  - `PATCH /api/v1/issues/:id/status` (pm_ba, admin; manage) body `{ status: 'resolved'|'closed', resolution_note: string (1–2000) }` → runs `issueService.resolveIssue(issueId, { status, note, actor, source: 'manual' })`.
  - `issueService.resolveIssue(...)` is the **single** resolution path used by both manual triage and `syncIssueStatusFromJira`: update issue; call `handleIssueResolution(itemId)` which reverts item to `in_progress` **and** sends the retest email only when `countOpenIssuesByChecklistItem === 0`. Remove the unconditional revert block in `syncIssueStatusFromJira` (A1).
  - Manual resolve with Jira key → `jiraService.addJiraComment(key, 'Resolved in UATPilot by <name>: <note>')`, failures logged only.
  - `issueMonitorService`: also run `issueService.retryFailedJiraSyncs()` every **30 min**.
  - `POST /issues/enhance`: `requireRole('business_user','pm_ba','admin')` + `geminiEndpointLimiter`.
  - Reporting an issue calls `assertChecklistEditable(checklistId, { reason: '<name> raised an issue' })` before creating.

- [ ] **Step 1: Tests**

```js
test('A1: item with 2 open issues; Jira resolves one → item stays issue_raised, no retest email', ...);
test('A1: resolving the last open issue → item in_progress + one retest email', ...);
test('A2: PM manually resolves failed-sync issue with note → resolved; sign-off can now be generated', ...);
test('manual resolve requires note (400) and manage rights (business_owner → 403, outsider → 404)', ...);
test('GET /issues?checklist_item_id=<other project item> → empty', ...); // Review Focus #3
test('POST /issues/enhance as business_owner → 403', ...);
test('raising an issue on a ready-signoff checklist cancels the signoff', ...);
```

- [ ] **Step 2: FAIL. Step 3: Implement. Step 4: PASS.**
- [ ] **Step 5: Commit** — `fix: issue resolution correctness, manual triage, scoped issues`

---

### Task 10: Stats and audit-log scoping

**Files:**
- Modify: `src/controller/statsController.js` (and any stats SQL it uses), `src/services/auditLogService.js`, `src/models/auditLogModel.js`
- Test: `test/integration/statsAudit.test.js`

**Interfaces:**
- Consumes: `scopeSql`.
- Produces: pm_ba / business_owner / business_user stats count only rows under accessible projects; admin unchanged. All stats endpoints accept optional `?project_id=` (inaccessible id → zeros, not 404, so the switcher can't probe). `GET /checklists` and `GET /signoffs` accept `?project_id=` too. Audit logs for business_owner restricted to entries whose `(entity_type, entity_id)` resolves to an accessible project (join on brds/checklists/checklist_items/issues/signoffs/projects); entries with unresolvable entities (deleted, user.*) hidden from non-admins.

- [ ] **Step 1: Tests** — two projects with known counts; each role's stats reflect only their project; business_owner audit list excludes the other project's entries; admin sees both.
- [ ] **Step 2: FAIL. Step 3: Implement. Step 4: PASS.**
- [ ] **Step 5: Commit** — `feat: project-scoped stats and audit logs`

---

### Task 11: Notification recipients + item-updated email (debounced) + retest revert

**Files:**
- Create: `src/services/itemUpdateNotifier.js`
- Modify: `src/services/notificationService.js` (`resolveCoordinators`, `resolveBusinessOwners`), `src/services/emailTemplateService.js` (`EMAIL_TYPES.CHECKLIST_ITEM_UPDATED`, template + `BREVO_TEMPLATE_CHECKLIST_ITEM_UPDATED` env with inline-HTML fallback like existing types), `src/services/redisService.js` (two helpers below), `src/services/checklistService.js` (call notifier after edit), `src/index.js` (start flush interval)
- Test: `test/integration/notifications.test.js`, `test/unit/itemUpdateNotifier.test.js`

**Interfaces:**
- Consumes: `checklistService.updateChecklistItem → { item, changed }` (Task 7).
- Produces:
  - `notificationService.resolveCoordinators({ projectId })` → `[projectPm]`, fallback all admins. Remove the "earliest pm_ba" fallback. All callers (issue reported, assignment confirmation, coordinator escalation, Jira failure) pass `projectId`.
  - `notificationService.resolveBusinessOwners({ projectId })` → business_owner members; fallback admins + PM.
  - `redisService.setItemUpdatePending(itemId, assigneeId, payload, windowSec = 300): Promise<boolean>` (false if Redis unavailable); `redisService.popDueItemUpdates(nowMs): Promise<Array<{ itemId, assigneeId, payload }>>`.
  - `itemUpdateNotifier.onItemEdited({ item, previousItem, changed, editor }): Promise<void>` — no assignee or no substantive change → return; create in-app notification now; if item was `completed` → set `pending`, clear `completed_at`, reschedule reminder if `dueAt`; merge into pending payload keeping **first `from`, latest `to`** per field; if `setItemUpdatePending` returns false → send email immediately.
  - `itemUpdateNotifier.flushDue(now = Date.now()): Promise<number>` — for each due entry drop fields where `from === to`; if none remain, send nothing (Review Focus #4); else dispatch `CHECKLIST_ITEM_UPDATED` email with idempotency key `item_updated:${itemId}:${assigneeId}:${windowStartMs}`. Started in `index.js` with `setInterval(flushDue, 60_000)`.
  - Email data: `projectName, checklistItemTitle, changes: [{ field, from, to }], editorName, revertedToPending: boolean, itemUrl` (`${clientUrl}/dashboard/business-user`).

- [ ] **Step 1: Tests**

```js
// integration
test('issue reported emails the project PM, not another pm_ba', ...);
test('PM missing → admins receive issue email', ...);
test('signoff-ready goes to business_owner members only', ...);
test('editing description of assigned completed item → in-app notification, item pending, one email after flush', ...);
test('three edits within window → one email with first-from/last-to', ...);
test('edit then revert within window → no email', ...);                 // Review Focus #4
test('groupId-only change and unassigned item → no notification', ...);
// unit
test('Redis unavailable → email sent immediately', ...);
```

- [ ] **Step 2: FAIL. Step 3: Implement. Step 4: PASS.**
- [ ] **Step 5: Commit** — `feat: project-aware recipients and debounced item-updated emails`

---

### Task 12: Cloudinary storage for BRD files

(Added per user instruction to use Cloudinary for uploads; BRD files are the only uploads this round.)

**Files:**
- Create: `src/services/fileStorageService.js`, `test/unit/fileStorageService.test.js`
- Modify: `src/services/brdService.js` (upload + delete), `src/config/env.js` (`cloudinary: { cloudName, apiKey, apiSecret }`), `package.json` (`npm i cloudinary`)

**Interfaces:**
- Produces:
  - `saveBrdFile(tempPath: string, originalName: string): Promise<{ storagePath: string }>` — Cloudinary configured → `cloudinary.v2.uploader.upload(tempPath, { resource_type: 'raw', type: 'authenticated', folder: 'uatpilot/brds' })`, returns `storagePath = 'cloudinary:' + public_id`, then deletes the temp file; not configured → existing local `uploads/brds` behaviour.
  - `deleteBrdFile(storagePath): Promise<void>` — `cloudinary:` prefix → `uploader.destroy(publicId, { resource_type: 'raw', type: 'authenticated' })`; else `fs.unlink`. Errors logged, not thrown.
- Text extraction keeps reading the temp file **before** `saveBrdFile` is called. BRD delete: DB delete first, then `deleteBrdFile` (fixes audit A8 ordering).

- [ ] **Step 1: Unit tests** (mock `cloudinary`): configured → upload called with `resource_type:'raw', type:'authenticated'` and returns `cloudinary:<id>`; unconfigured → local path; `deleteBrdFile('cloudinary:x')` calls destroy; destroy failure doesn't throw.
- [ ] **Step 2: FAIL. Step 3: Implement. Step 4: PASS.**
- [ ] **Step 5: Manual check** — with the dev stack up, upload a BRD via the API and confirm it appears in the Cloudinary console under `uatpilot/brds`; delete it and confirm it's gone.
- [ ] **Step 6: Commit** — `feat: store BRD files in Cloudinary when configured`

---

### Task 13: Frontend — projects, members, BRD upload/move

**Files:**
- Create: `src/pages/pm-ba/ProjectsList.tsx`, `src/pages/pm-ba/ProjectDetail.tsx`, `src/components/ProjectMembersPanel.tsx`, `src/components/MoveBrdDialog.tsx`, `src/test/ProjectMembersPanel.test.tsx`
- Modify: `src/utils/api.ts`, `src/App.tsx`, `src/components/DashboardLayout.tsx`, `src/pages/pm-ba/Dashboard.tsx`

**Interfaces:**
- Consumes: Task 4/5 endpoints.
- Produces `api.ts` methods: `getProjects()`, `getProject(id)`, `createProject(body)`, `updateProject(id, body)`, `getProjectMembers(id)`, `addProjectMembers(id, userIds)`, `removeProjectMember(id, userId)`, `moveBrd(brdId, projectId)`; `uploadBrd` gains `projectId`.
- Routes: `/projects` (pm_ba, admin, business_owner, business_user — read-only for the last two), `/projects/:id`. Sidebar: "Projects" entry for all roles; fix the dead "BRDs" link to point to `/projects`.
- Project switcher (§6.9 Navbar) in `DashboardLayout` for pm_ba and business_owner: a select of accessible projects ("All projects" default) stored in `localStorage` key `uatpilot.projectFilter` and passed as `project_id` to dashboard list/stats calls.
- ProjectDetail: BRDs grouped by release; "Upload BRD" (project preselected); Members tab (PM/admin only) with remove confirmation listing items that will be unassigned (call `GET /checklists`… or show count returned after removal — builder's choice); "Unassigned — …" projects show a banner + per-BRD "Move to project…".

- [ ] **Step 1: Vitest** — `ProjectMembersPanel` renders members, hides add/remove for non-PM, calls `removeProjectMember` after confirm.
- [ ] **Step 2: FAIL. Step 3: Implement. Step 4: PASS** (`npm test -- --run`).
- [ ] **Step 5: Manual check** with `docker compose up`: create project, add member, upload BRD into it, log in as another tester → project not visible.
- [ ] **Step 6: Commit** — `feat(ui): projects, members and BRD move`

---

### Task 14: Frontend — checklist add/edit, groups, sign-off & issue UX

**Files:**
- Create: `src/components/AddChecklistItemForm.tsx`, `src/test/AddChecklistItemForm.test.tsx`
- Modify: `src/utils/api.ts`, `src/pages/pm-ba/ChecklistReview.tsx`, `src/components/ChecklistGroupCard.tsx`, `src/pages/business-user/Dashboard.tsx`, `src/pages/business-user/Notifications.tsx`, `src/pages/pm-ba/SignoffReview.tsx`, `src/pages/business-owner/SignoffReview.tsx`, `src/components/IssuesTab.tsx`

**Interfaces:**
- Consumes: Tasks 6–9, 11 endpoints/types.
- Produces `api.ts`: `addChecklistItem(checklistId, body)`, `resolveIssue(id, { status, resolution_note })`, `retryJiraSync(id)`, group methods for existing group routes.
- ChecklistReview: "Add item" (inline form, optional group); edit form fields = description, BRD reference, due date, group (no status); assignee dropdown = project members (`getProjectMembers`); render `ChecklistGroupCard`s; disable "Generate sign-off" while a sign-off is `ready`; when checklist is `archived` show "Signed off — read only" and disable all edits; surface 409 messages instead of `alert()`.
- Issues: PM sees "Resolve" (note required) and, for failed sync, "Retry Jira".
- Tester dashboard: items grouped by project; Notifications renders `checklist_item_updated` with from → to list.
- Sign-off pages: show `cancelled_reason` when a sign-off was withdrawn.

- [ ] **Step 1: Vitest** — `AddChecklistItemForm` requires description, submits `{ description, groupId, assignedTo }`, shows server error text.
- [ ] **Step 2: FAIL. Step 3: Implement. Step 4: PASS.**
- [ ] **Step 5: Manual check** end-to-end: add item → assign → tester completes → PM edits description → tester gets in-app notice immediately and one email ~5 min later, item back to pending; approve sign-off → checklist read-only.
- [ ] **Step 6: Commit** — `feat(ui): checklist item add/edit, groups, triage and sign-off states`

---

### Task 15: Final verification

- [ ] **Step 1:** `cd backend && npx jest --runInBand` → all PASS.
- [ ] **Step 2:** `cd frontend && npm test -- --run && npm run build` → PASS, build succeeds.
- [ ] **Step 3:** `docker compose up --build` → api log shows migrations 017–020 applied, server up.
- [ ] **Step 4:** Update `README.md` roles/features section (projects, members-only access) and `backend/BRD_API_REFERENCE.md` (new/changed endpoints). Commit — `docs: projects and access model`.
