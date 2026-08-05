# AI-Powered UAT Coordination & Sign-Off Assistant — Master Prompt Sequence

**How to use this file:** Each numbered prompt is meant to be pasted, one at a time, into your AI coding agent (Claude Code, Cursor, etc.), inside your project repo. Do them in order — each one assumes the previous ones are done. Don't skip ahead; a lot of prompts deliberately reference exact table/column/field names defined in earlier prompts so the agent can't invent its own.

Every prompt includes a **"Do not deviate"** block. Paste that block as-is — it's there to stop the agent from filling PRD gaps with guesses instead of the decisions made here.

**Global decisions locked in for the whole project** (PRD marked these "Not Specified," so these are the actual choices you're committing to):

- **Roles (replacing student/faculty/admin):** `business_user`, `pm_ba`, `business_owner`, `admin`
- **Checklist item states:** `pending → in_progress → completed`, with `blocked` and `issue_raised` as side-branches from `pending`/`in_progress`
- **Issue states:** mirrors Jira via webhook: `open → assigned → resolved → closed`
- **Sign-off states:** `draft → ready → approved` or `draft → ready → rejected` (rejected can be manually reset to `draft` by `pm_ba`)
- **Notification channel:** Email only (Brevo), as PRD confirms — no Slack/Teams
- **API style:** REST, JSON, versioned under `/api/v1`
- **Auth flow:** Firebase Authentication (ID token) → verified by Express middleware → role pulled from a `users` table in Postgres (Firebase holds identity only, not role/permissions)

---

## Prompt 0 — Role Migration & Repo Reset

```
I'm converting an existing repo from a 3-role auth system (student, faculty, admin) 
into a 4-role UAT coordination system. Do NOT rebuild auth from scratch — refactor 
the existing Firebase Authentication + role-based dashboard routing that's already 
working.

New roles (exact string values, use these everywhere — no synonyms, no extra roles):
- business_user  (was: student)
- pm_ba          (was: faculty)
- business_owner (new role — does not map to anything existing, must be added)
- admin          (was: admin, keep as-is)

Tasks:
1. Find every place the old role strings ("student", "faculty", "admin") appear — 
   in the Postgres schema/migrations, Express middleware, route guards, React 
   route config, and any dashboard component names or folder names. List every 
   file before changing anything.
2. Update the database: if there's a `role` column with a CHECK constraint or enum 
   type listing the old roles, write a migration that alters it to the new 4 values. 
   Do not silently allow arbitrary role strings — keep it constrained.
3. Update Express role-checking middleware to recognize the 4 new roles. Preserve 
   the existing token-verification logic; only change the role list/mapping.
4. Update React role-based redirect logic so each of the 4 roles lands on its own 
   dashboard route: /dashboard/business-user, /dashboard/pm-ba, 
   /dashboard/business-owner, /dashboard/admin. Rename existing dashboard 
   components/folders to match (e.g. StudentDashboard -> BusinessUserDashboard) 
   rather than creating new duplicate ones.
5. Each dashboard can be a near-empty placeholder for now (title + role name shown) 
   — we build real dashboard content in later prompts. Don't build features yet.
6. Do not touch the Redis or Postgres connection configuration in this step — 
   that's handled in the next prompt.

After the changes, show me:
- The diff/list of every file touched
- The new role constraint/enum definition
- Confirmation that all 4 dashboard routes resolve and redirect correctly after login
```

**Do not deviate:** Only these 4 role strings exist: `business_user`, `pm_ba`, `business_owner`, `admin`. Do not add a `qa` or `developer` role — the PRD explicitly says those permissions are "Not Specified," so we're leaving them out rather than guessing.

---

## Prompt 1 — Docker & Environment Configuration Audit

```
I already have initial Redis and Postgres configuration in this repo. Before adding 
any new services, audit and finalize the Docker setup.

Tasks:
1. Show me the current docker-compose.yml (or equivalent) and Dockerfiles as they 
   exist right now.
2. Ensure there are separate services for: postgres, redis, backend (Express), 
   frontend (React, dev server for now). Use official postgres:16-alpine and 
   redis:7-alpine images unless the existing config already pins different 
   versions — don't silently change pinned versions.
3. Create a single `.env.example` at the repo root listing every environment 
   variable the whole stack will eventually need, grouped by service, with 
   placeholder values (never real secrets). Include at minimum:
   - DATABASE_URL, PGUSER, PGPASSWORD, PGDATABASE, PGHOST, PGPORT
   - REDIS_URL, REDIS_HOST, REDIS_PORT
   - FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY, 
     FIREBASE_WEB_API_KEY (for frontend SDK)
   - GEMINI_API_KEY, GEMINI_MODEL (default it to a current Gemini model name — 
     tell me which one you're defaulting to and why)
   - JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN, JIRA_PROJECT_KEY, 
     JIRA_UAT_LABEL (e.g. "uat-origin")
   - BREVO_API_KEY, BREVO_SENDER_EMAIL, BREVO_SENDER_NAME
   - NODE_ENV, PORT, CLIENT_URL, JWT_ISSUER_CHECK (if applicable)
4. Add healthchecks to the postgres and redis services in docker-compose so the 
   backend container waits for both to be ready before starting (depends_on with 
   condition: service_healthy).
5. Add a docker-compose.override.yml (or dev-specific profile) for local hot-reload 
   (nodemon for backend, vite/CRA dev server for frontend) so production compose 
   stays clean for later.
6. Do not add Jira, Gemini, or Brevo service containers — those are external APIs, 
   not services we run. Just wire the env vars.

Show me the final docker-compose.yml, both Dockerfiles, and .env.example. Confirm 
`docker compose up` brings up postgres + redis + backend + frontend cleanly with 
no errors.
```

**Do not deviate:** No mock/local versions of Gemini, Jira, or Brevo — they are always called as real external HTTPS APIs, even in dev. If a key is missing in dev, the specific module should fail loudly with a clear error, not silently stub the response — this is decided later precisely in Prompt 17 (error handling), not here.

---

## Prompt 2 — PostgreSQL Schema & Migrations

```
Design and implement the full Postgres schema for this system using a migration 
tool consistent with what's already in the repo (if none exists, use node-pg-migrate 
or Knex migrations — tell me which you're choosing and why).

Build exactly these tables (derived directly from the PRD's confirmed entities — 
do not add extra tables or speculative columns beyond what's listed):

1. users
   - id (uuid, pk), firebase_uid (text, unique, not null), email (text, unique), 
     display_name (text), role (enum: business_user, pm_ba, business_owner, admin), 
     created_at, updated_at

2. brds
   - id (uuid, pk), title (text), original_filename (text), storage_path (text), 
     raw_text (text, nullable — extracted content), uploaded_by (fk -> users.id), 
     release_name (text), status (enum: uploaded, processing, processed, failed), 
     created_at, updated_at

3. checklists
   - id (uuid, pk), brd_id (fk -> brds.id), release_name (text), 
     generated_by_model (text, e.g. "gemini-<version>"), status 
     (enum: draft, active, archived), created_at, updated_at

4. checklist_items
   - id (uuid, pk), checklist_id (fk -> checklists.id), 
     source_ac_reference (text, nullable — traceability back to the BRD clause), 
     description (text, not null), assigned_to (fk -> users.id, nullable), 
     status (enum: pending, in_progress, completed, blocked, issue_raised), 
     comment (text, nullable), evidence_url (text, nullable), 
     due_at (timestamptz, nullable), completed_at (timestamptz, nullable), 
     created_at, updated_at

5. issues
   - id (uuid, pk), checklist_item_id (fk -> checklist_items.id), 
     reported_by (fk -> users.id), description (text), severity 
     (enum: low, medium, high, critical, default medium), 
     jira_issue_key (text, nullable, unique), jira_status (text, nullable), 
     status (enum: open, assigned, resolved, closed), created_at, updated_at

6. signoffs
   - id (uuid, pk), checklist_id (fk -> checklists.id), 
     generated_by_model (text), summary_text (text), 
     completion_stats (jsonb — counts of complete/blocked/total), 
     issue_stats (jsonb — counts by status), 
     status (enum: draft, ready, approved, rejected), 
     decided_by (fk -> users.id, nullable), decided_at (timestamptz, nullable), 
     rejection_reason (text, nullable), created_at, updated_at

7. audit_logs
   - id (uuid, pk), actor_id (fk -> users.id, nullable — nullable for system 
     actions like AI generation), action (text, e.g. "checklist_item.status_changed"), 
     entity_type (text), entity_id (uuid), 
     metadata (jsonb — before/after values), created_at

Requirements:
- Every foreign key has an explicit ON DELETE behavior — think through and tell me 
  what you chose for each (e.g. RESTRICT vs CASCADE) and why, don't default 
  everything to CASCADE without reasoning.
- Add indexes on all foreign keys and on checklist_items.status, issues.status, 
  signoffs.status (these will be queried/filtered constantly).
- created_at/updated_at default to now(), updated_at auto-updates via trigger.
- Write the migrations as incremental, reversible (up/down) files, not one giant 
  schema dump.
- After migrating, seed 4 test users, one per role, so I can test auth immediately.

Show me every migration file and the final ERD (as a text/mermaid diagram) before 
running anything.
```

**Do not deviate:** These are the only 7 tables. Do not add a separate `notifications` or `reminders` table yet — reminder scheduling in Prompt 11 will reuse `checklist_items.due_at` plus Redis, not a new Postgres table, unless Prompt 11 explicitly says otherwise.

---

## Prompt 3 — Redis Integration Strategy

```
Redis is already configured in Docker but not yet used anywhere in the app. Define 
and implement its actual usage — the PRD only confirms Redis as "Caching 
(specific use-cases Not Specified)" so we're deciding the use-cases now, don't 
invent others beyond these three:

1. Session/token cache: cache verified Firebase ID token -> user record (id, role) 
   for 5 minutes, keyed by token hash, to avoid hitting Postgres on every 
   authenticated request. Invalidate on role change.
2. Reminder scheduling queue: a sorted set (ZSET) keyed by 
   "reminders:pending", score = due_at unix timestamp, member = checklist_item_id. 
   A worker (built in Prompt 11) will poll this. Do not build the worker yet — 
   just the Redis read/write utility functions.
3. Gemini response cache (optional, short TTL): cache checklist-generation 
   results keyed by a hash of the BRD content for 1 hour, so accidental duplicate 
   generation requests for the same BRD don't burn API quota. Skip this if it adds 
   meaningful complexity — tell me your tradeoff reasoning either way.

Implement a single `redisClient` module the rest of the backend imports, with 
typed helper functions for each use-case above (not raw client calls scattered 
across the codebase). Add connection retry/backoff so the backend doesn't crash 
if Redis is briefly unavailable — log a warning and degrade gracefully (e.g. skip 
cache, hit Postgres directly) rather than throwing.

Show me the redis module and how it plugs into the auth middleware from Prompt 0/5.
```

**Do not deviate:** Redis is never the source of truth for anything — Postgres and Jira are. If Redis is down, the app must keep working (slower), not fail.

---

## Prompt 4 — Express Backend Core Structure

```
Set up the core Express backend architecture before building any feature routes. 
This is structural scaffolding only — no business logic yet.

Tasks:
1. Organize the backend as: 
   /src/routes, /src/controllers, /src/services, /src/middleware, /src/models 
   (or /db if using raw SQL/query builder), /src/utils, /src/config
2. Central error-handling middleware: every thrown error becomes a consistent 
   JSON shape: { error: { code, message, details } }. No stack traces leak to 
   the client outside development mode.
3. Request validation: pick one library (zod or joi — tell me which and why) and 
   set up a reusable "validate(schema)" middleware pattern all future routes will use.
4. Logging: structured request logging (method, path, status, duration, user id if 
   authenticated) — pick a logger (pino recommended for Express) and wire it in.
5. All routes mounted under /api/v1, with a health check at /api/v1/health that 
   checks Postgres and Redis connectivity and returns their status individually.
6. CORS configured to only allow the CLIENT_URL from env, not "*".

Do not build any of the actual feature endpoints (BRD, checklist, issues, etc.) in 
this prompt — those come in dedicated prompts later, each with its own exact 
route/field spec. This prompt is purely the skeleton they'll all plug into.

Show me the folder structure and each core file.
```

---

## Prompt 5 — Firebase Auth + RBAC Middleware (Backend)

```
Build the real authentication/authorization middleware on top of the Express 
skeleton from Prompt 4, using the `users` table from Prompt 2 and the redis 
session cache from Prompt 3.

Tasks:
1. `authenticate` middleware: reads Bearer token from Authorization header, 
   verifies it with Firebase Admin SDK, checks Redis cache first (per Prompt 3), 
   falls back to Postgres users table by firebase_uid, attaches req.user = 
   { id, email, role } to the request. Returns 401 with our standard error shape 
   if invalid/missing/expired.
2. `requireRole(...roles)` middleware factory: returns 403 if req.user.role is 
   not in the allowed list. Must be composable, e.g. 
   requireRole('pm_ba', 'admin').
3. First-login provisioning: if a Firebase-authenticated user has no matching row 
   in `users` yet, create one — but do NOT default their role to anything 
   privileged. New users default to role = 'business_user' and must be promoted 
   manually by an admin (build a simple admin-only PATCH /api/v1/users/:id/role 
   endpoint for this — validate the new role is one of the 4 valid values).
4. Apply this middleware stack across the Express app: every route under /api/v1 
   except /health requires authenticate at minimum.

This is backend-only. Do not touch the React auth context/hooks yet — that's next.

Show me the middleware files, the user-provisioning logic, and the role-promotion 
endpoint.
```

**Do not deviate:** No self-service role selection at signup. Every new signup is `business_user` until an admin changes it. This directly protects BR-002 (approval must stay a real human decision by a real Business Owner, not someone who signed up and picked that role themselves).

---

## Prompt 6 — Frontend Design System (Clean / Modern / Classic)

```
Before building any feature UI, establish a shared design system for the React 
frontend. Brief: "clean, modern, classic" — meaning: generous whitespace, a 
restrained neutral palette with one accent color, serif or high-quality sans for 
headings (your call — pick one and justify it), no glassmorphism/neumorphism/heavy 
gradients, no trendy-for-trendy's-sake effects. This is an internal B2B 
approval/coordination tool used by business stakeholders — it should read as 
trustworthy and calm, not flashy.

Tasks:
1. Pick and set up a component approach: either Tailwind + a small set of custom 
   primitives, or Tailwind + shadcn/ui. Tell me which and why given this is an 
   internal enterprise tool.
2. Define design tokens: color palette (neutral base + one accent, plus semantic 
   colors for status: pending/gray, in_progress/blue, completed/green, 
   blocked/amber, issue_raised/red — matching the state machines from Prompt 2), 
   spacing scale, type scale, border-radius scale. Put these in one central 
   config/theme file, not scattered inline styles.
3. Build these reusable primitives first, with no feature logic: 
   Button, Card, Badge (for status), Table, Modal, Toast/notification, 
   FormField wrapper, EmptyState, Skeleton loader.
4. Build a shared AppShell layout: top nav showing the logged-in user's name/role 
   and a logout button, sidebar nav whose items change based on req.user.role 
   (reuse the role logic from Prompt 5/0), main content area.
5. Do not build any actual feature screens yet (no checklist views, no BRD upload 
   form) — this prompt only produces the reusable kit and shell that every later 
   screen will be built with.

Show me the component library file structure, the token/theme file, and a 
storybook-style preview page (or simple /design-system route) showing every 
primitive so I can review the look before we build real screens on top of it.
```

---

## Prompt 7 — Frontend Auth Integration & Role-Based Routing (Real)

```
Wire the real Firebase Authentication into the React frontend, replacing any 
placeholder auth from the old student/faculty/admin version, and connect it to 
the design system from Prompt 6.

Tasks:
1. Firebase client SDK initialized from env vars. Support email/password sign-in 
   as the baseline method (PRD doesn't specify which methods are required beyond 
   "support for multiple sign-in methods" — implement email/password now, and 
   structure the auth service so adding Google/Microsoft SSO later is a small 
   addition, not a rewrite. Don't build SSO yet.)
2. AuthContext/hook that exposes { user, role, loading, signIn, signOut }, backed 
   by Firebase's onAuthStateChanged, cross-checked against our backend's 
   GET /api/v1/me endpoint (build this endpoint too — returns req.user from 
   the auth middleware) so the frontend always trusts our Postgres role, not just 
   the Firebase token.
3. Protected route wrapper component: <RequireRole roles={[...]}> that redirects 
   unauthenticated users to /login and wrong-role users to their correct 
   dashboard.
4. Real login screen built with the design system primitives from Prompt 6 — 
   clean single-card centered form, no feature creep.
5. Confirm the 4 dashboards from Prompt 0 are now reached through this real auth 
   flow instead of any placeholder logic, and are wrapped in the AppShell.

Show me the auth context, the RequireRole component, the login screen, and confirm 
each of the 4 seeded test users (from Prompt 2) can log in and land on their 
correct dashboard shell.
```

---

## Prompt 8 — Module: BRD/Acceptance Criteria Ingestion (FR-001)

```
Implement FR-001 end to end: BRD/AC ingestion.

Backend:
- POST /api/v1/brds — role: pm_ba or admin only. Accepts multipart/form-data: 
  file (pdf, docx, or plain text/markdown — support these 3 formats, reject 
  others with a clear 400 error naming the allowed types) + release_name (text, 
  required) + title (text, required).
- Store the file in a local volume path for now (not S3 — PRD doesn't specify 
  cloud storage, don't add that dependency yet), path saved in storage_path.
- Extract raw text from the file (pdf-parse for PDFs, mammoth for docx, direct 
  read for .txt/.md) and store in raw_text. If extraction fails, set 
  brds.status = 'failed' and return a 422 with a clear message — do not silently 
  store an empty document.
- On success, status = 'uploaded', ready for the next module (Prompt 9) to pick up.
- GET /api/v1/brds — list, filterable by status and release_name, role: pm_ba, 
  business_owner, admin (business_owner needs read access for context even 
  though they don't upload).
- GET /api/v1/brds/:id — single record with raw_text included.

Frontend:
- Upload form on the pm_ba dashboard: file picker (drag-drop optional, plain file 
  input is fine), release name field, title field, submit button, upload 
  progress state, success/error toast using the design system.
- BRD list table on the same dashboard: title, release, status badge, uploaded 
  date, "Generate Checklist" action button — but that button should be disabled 
  and just show "coming in next step" for now, since Gemini generation is 
  Prompt 9's job, not this one.

Validation rules the PRD leaves open — these are the concrete decisions: 
max file size 10MB, allowed types .pdf/.docx/.txt/.md only.

Show me the route, controller, extraction service, and the upload form + list UI.
```

---

## Prompt 9 — Module: AI Checklist Generator (FR-002, Gemini)

```
Implement FR-002: converting a BRD/AC into a business-readable UAT checklist using 
the Gemini API. This is the highest-hallucination-risk module in the whole system 
— follow the spec below exactly, don't improvise the prompt design.

Backend:
- POST /api/v1/brds/:id/generate-checklist — role: pm_ba or admin. 
  - Reads brds.raw_text. If empty/status != 'uploaded', return 400.
  - Checks the Redis cache from Prompt 3 (hash of raw_text) first if you built 
    that optional cache — skip if you decided against it in Prompt 3.
  - Calls Gemini with a system instruction that does ALL of the following 
    (write this exact instruction into the prompt template, don't paraphrase it 
    away):
    "You are converting a technical Business Requirement Document / Acceptance 
    Criteria into a checklist for NON-technical business users to manually 
    verify. Rules: (1) Each checklist item must be a single, concrete, 
    yes/no-verifiable action a business user can perform without technical 
    knowledge. (2) Do not include implementation details, code, or technical 
    jargon. (3) Each item must include a `source_reference` field: a short quote 
    or clause identifier from the original text that this item is derived from — 
    if you cannot point to a specific source clause, do not invent the item. 
    (4) Return ONLY valid JSON matching this schema, no markdown fences, no 
    preamble: { \"items\": [ { \"description\": string, \"source_reference\": 
    string } ] }"
  - Parse the JSON response defensively (strip accidental code fences, validate 
    against the schema with zod/joi before trusting it). If parsing/validation 
    fails, retry once with an explicit "your last response was not valid JSON, 
    return only the JSON object" follow-up; if it fails twice, mark the 
    generation as failed and return a 502 with a clear message — never fall back 
    to a partially-parsed or guessed structure.
  - On success: create a `checklists` row (status='draft', generated_by_model = 
    the exact Gemini model string used) and one `checklist_items` row per 
    returned item (status='pending', source_ac_reference = the model's 
    source_reference).
  - Update brds.status = 'processed'.
  - Write an audit_logs entry: action = 'checklist.generated', actor_id = null 
    (system/AI action), metadata = { brd_id, checklist_id, item_count, model }.
- GET /api/v1/checklists/:id — includes all items, role: pm_ba, business_owner, 
  business_user (business_user only sees items assigned to them — filter this in 
  the service layer, not just the frontend).

Frontend:
- Enable the "Generate Checklist" button from Prompt 8 to call this endpoint, 
  show a loading state (Gemini calls take a few seconds), then navigate to a new 
  checklist review screen showing every generated item with its source_reference 
  visible next to it (this traceability display is the hallucination safeguard 
  the PRD recommends in Section 15 — make it visually prominent, not a tooltip 
  buried somewhere).
- pm_ba must be able to edit or delete an item here before it's assigned 
  (human-review-before-assignment, per the PRD's recommended safeguard) — build 
  simple inline edit/delete, checklist stays status='draft' until pm_ba clicks 
  "Finalize checklist" which sets status='active'.

Show me the Gemini service module (prompt template + parsing/retry logic 
separated cleanly from the route handler), the generation endpoint, and the 
review/edit screen.
```

**Do not deviate:** Every checklist item must carry a `source_reference`. If you're tempted to make this field optional to "simplify," don't — it's the core hallucination mitigation the PRD calls out by name in Section 15, and dropping it silently reintroduces the exact risk we're guarding against.

---

## Prompt 10 — Module: Checklist Assignment & Completion Tracking (FR-003, FR-004)

```
Implement FR-003 and FR-004.

Backend:
- PATCH /api/v1/checklist-items/:id/assign — body: { assigned_to: userId }. 
  Role: pm_ba, admin. Validates the target user has role business_user (reject 
  otherwise — a checklist item cannot be assigned to a pm_ba or business_owner). 
  Writes audit_logs entry.
- PATCH /api/v1/checklist-items/:id/status — body: { status, comment?, 
  evidence_url? }. Role: business_user (only if assigned_to === req.user.id — 
  enforce this, a business_user cannot update someone else's item), or pm_ba/admin 
  as an override. Valid status values: pending, in_progress, completed, blocked 
  (issue_raised is set automatically by Prompt 12's issue-creation flow, not 
  directly via this endpoint — reject direct writes of issue_raised here with a 
  400 explaining why). Setting status='completed' sets completed_at = now(). 
  Writes audit_logs entry with before/after status in metadata.
- GET /api/v1/checklists/:id/progress — returns aggregate counts by status and 
  percentage complete, role: pm_ba, business_owner, admin.

Frontend:
- business_user dashboard: "My Checklist Items" table — description, release, 
  status badge, due date, inline status-change dropdown (only the valid next 
  states per the state machine — don't show illegal transitions), comment field, 
  evidence URL field.
- pm_ba dashboard: checklist detail view with a per-item assignment dropdown 
  (populated from users where role=business_user), and a live progress bar/stat 
  block using the /progress endpoint.
- business_owner dashboard: read-only progress view across active checklists — 
  no edit controls, matches their PRD-defined role as approver, not executor.

Show me both endpoints, the state-transition validation logic (reject illegal 
transitions server-side, not just client-side), and all three dashboard views.
```

---

## Prompt 11 — Module: Reminder Engine (FR-005, Brevo + Redis)

```
Implement FR-005 using the Redis ZSET scheduling utility built in Prompt 3.

Backend:
- When a checklist_item is assigned (Prompt 10) or its due_at is set/changed, 
  add/update its entry in the "reminders:pending" Redis ZSET (score = due_at 
  unix timestamp).
- Build a background worker (a simple setInterval loop running every 5 minutes 
  inside the backend process is fine for now — don't add a separate job-queue 
  service like BullMQ unless you think it's clearly warranted, tell me your 
  reasoning either way) that:
  1. Reads all ZSET members with score <= (now + 24 hours) — i.e. items due 
     within the next 24 hours (this is the concrete "approaching deadline" 
     threshold the PRD left unspecified).
  2. For each, checks current status in Postgres — if it's already completed or 
     blocked, skip and remove from the ZSET (no point reminding).
  3. If still pending/in_progress, calls the Brevo Email API to send a reminder 
     to the assigned user's email, using a simple branded HTML template (item 
     description, release name, due date, a link to the checklist).
  4. To avoid spamming, only send one reminder per item per 24-hour window — 
     track "last reminded at" (store this on checklist_items as a new nullable 
     column reminded_at, migration required) and skip if reminded_at is within 
     the last 24 hours.
  5. On Brevo API failure, log the error and leave the item in the ZSET to retry 
     next cycle — do not remove it, do not crash the worker loop.
- Write an audit_logs entry per reminder sent: action = 'reminder.sent'.

Show me the migration for reminded_at, the ZSET scheduling utility usage, the 
worker loop, and the Brevo email service module with its template.
```

---

## Prompt 12 — Module: Issue Reporting + Jira Integration (FR-006, FR-007)

```
Implement FR-006 and FR-007 together since they're tightly coupled in the PRD.

Backend:
- POST /api/v1/checklist-items/:id/issues — role: business_user (only for items 
  assigned to them). Body: { description (required), severity (optional, 
  default 'medium') }.
  1. Insert into `issues` table, status='open'.
  2. Set the parent checklist_items.status = 'issue_raised'.
  3. Call the Jira REST API to create an issue in JIRA_PROJECT_KEY with: 
     summary = a short auto-generated title from the description, 
     description = full description + a back-link to the checklist item 
     (include the internal checklist_item_id and BRD title in the Jira 
     description body for traceability), and label = JIRA_UAT_LABEL (from env, 
     e.g. "uat-origin") — this label is the mechanism that keeps these visually 
     and query-ably separate from QA defects in Jira, per BR-003. Do not use a 
     custom Jira issue type unless the org's Jira is confirmed to have one — 
     default to the standard "Bug" or "Task" type plus the label, and tell me 
     this assumption explicitly.
  4. Store the returned Jira issue key in issues.jira_issue_key.
  5. If the Jira API call fails, still keep the local issue record (status stays 
     'open', jira_issue_key stays null) and set a jira_sync_status='failed' 
     column (migration required) so it can be retried — do not fail the whole 
     request just because Jira is down, the business user's report must not be 
     lost.
  6. Write audit_logs entry: action = 'issue.reported'.
- GET /api/v1/issues — filterable by status, role: pm_ba, business_owner, admin.

Frontend:
- On the business_user's checklist item row, a "Report Issue" button opens a 
  modal (design system Modal component) with description + severity fields.
- pm_ba dashboard gets an "Issues" tab: table of all issues with status, 
  severity, linked Jira key (as a clickable link to the Jira issue if 
  JIRA_BASE_URL + key are present), and sync status if Jira creation failed.

Show me the Jira service module (isolated from the route handler, so it's 
independently testable/mockable), the endpoint, the migration for 
jira_sync_status, and both UI pieces.
```

---

## Prompt 13 — Module: Issue Resolution Monitoring (FR-008)

```
Implement FR-008: keeping our local issue status in sync with Jira's real status.

Backend — pick ONE of these two approaches and justify your choice given we 
don't control the org's Jira instance setup:
- Option A (webhook): expose POST /api/v1/webhooks/jira, register it as a Jira 
  webhook for issue-updated events scoped to JIRA_UAT_LABEL, verify the webhook 
  with a shared secret (add JIRA_WEBHOOK_SECRET to env), update issues.jira_status 
  and issues.status (map Jira's status to our open/assigned/resolved/closed) on 
  each event.
- Option B (polling): a background loop (reuse the pattern from Prompt 11's 
  worker) every 10 minutes queries Jira for all issues with jira_issue_key set 
  and status not in (resolved, closed), updates local records.

Recommend Option A if the org's Jira is cloud-hosted and can reach our backend 
publicly; recommend Option B if that's uncertain (more portable, no inbound 
network requirement). Tell me which you're implementing and why, then implement 
only that one — don't build both.

Whichever you pick:
- Write audit_logs entry on every status change: action = 'issue.status_synced'.
- When an issue transitions to resolved/closed, check if its parent 
  checklist_item is still status='issue_raised' with no OTHER open issues 
  attached — if so, revert it to its prior actionable status (in_progress, 
  since the business user still needs to confirm the checklist item itself). 
  Do not auto-complete the checklist item — that's still a human action.

Show me the chosen implementation end to end, including how it updates 
checklist_items status.
```

---

## Prompt 14 — Module: AI Sign-Off Summary Generator (FR-009, BR-001, Gemini)

```
Implement FR-009, gated strictly by BR-001.

Backend:
- POST /api/v1/checklists/:id/generate-signoff — role: pm_ba, admin.
  1. Enforce BR-001 server-side before calling Gemini at all: query 
     checklist_items for this checklist — ALL must be status='completed' 
     (blocked items block sign-off too, per BR-001's "all checklist items are 
     complete" wording — treat blocked as not-complete). Query issues joined 
     through checklist_items for this checklist — none may be status in 
     (open, assigned). If either condition fails, return 409 with a message 
     listing exactly which items/issues are still outstanding — do not attempt 
     generation.
  2. If both conditions pass, gather: completion_stats (counts), issue_stats 
     (counts and list of resolved issue summaries), and call Gemini with a 
     system instruction to produce an executive-readable sign-off summary: 
     "Write a concise, non-technical executive summary confirming this release 
     has completed UAT. State the release name, checklist completion count, 
     number of issues raised and resolved during UAT, and note there are zero 
     outstanding items. Do not speculate about production readiness beyond what 
     UAT covers. Return plain text, 150-250 words, no markdown headers."
  3. Store the result in `signoffs`: status='ready', summary_text, 
     completion_stats, issue_stats, generated_by_model.
  4. Write audit_logs entry: action = 'signoff.generated'.
- GET /api/v1/signoffs/:id — role: pm_ba, business_owner, admin.

Frontend:
- pm_ba checklist detail view: "Generate Sign-Off" button, disabled with a 
  tooltip explaining why (via the progress data from Prompt 10) until BR-001's 
  conditions are actually met — don't just rely on the backend 409, give the 
  user a clear reason in the UI before they even try.
- New sign-off review screen: shows the AI summary text, completion stats, issue 
  stats, and (for business_owner only) Approve/Reject controls — built in the 
  next prompt.

Show me the endpoint with the BR-001 guard clause clearly separated from the 
Gemini call (the guard must run and fail fast BEFORE any API cost is incurred), 
and the summary prompt template.
```

---

## Prompt 15 — Module: Business Owner Approval Workflow (FR-010, BR-002)

```
Implement FR-010, the sole human-approval gate in this system (BR-002).

Backend:
- PATCH /api/v1/signoffs/:id/decision — role: business_owner ONLY (not pm_ba, 
  not admin — this is a hard rule per BR-002, do not add an admin override 
  here). Body: { decision: 'approved' | 'rejected', rejection_reason?: string 
  (required if decision is 'rejected') }.
  1. Only valid if signoffs.status === 'ready' — reject with 409 otherwise.
  2. Sets status, decided_by = req.user.id, decided_at = now(), 
     rejection_reason if provided.
  3. Writes audit_logs entry: action = 'signoff.decided', metadata includes the 
     decision and reason.
  4. On rejection: also set the parent checklists.status back to reflect it 
     needs rework (your call on the exact checklist status value — reuse 
     existing enum values from Prompt 2 rather than adding a new one, tell me 
     which you chose and why).

Frontend:
- On the sign-off review screen from Prompt 14, business_owner sees Approve / 
  Reject buttons (Reject opens a small modal requiring the reason field — don't 
  allow empty rejection reasons, this is the accountability mechanism the PRD's 
  audit requirement depends on). pm_ba and admin see the same screen read-only, 
  no decision buttons at all (not even disabled ones — they simply don't render, 
  so it's unambiguous this isn't their action).
- After a decision, show it clearly on the checklist/BRD's overall status 
  (approved = green banner, rejected = amber banner with the reason visible).

Show me the endpoint with the role check made impossible to bypass (test it: 
confirm a pm_ba or admin token gets 403, not just a hidden frontend button), and 
the review screen's two states.
```

**Do not deviate:** No role except `business_owner` may ever call this endpoint successfully. This is the one place in the whole system where "admin override" must NOT exist — BR-002 says the system must not auto-approve, and an admin backdoor defeats that same principle in spirit even if it's technically human-triggered.

---

## Prompt 16 — Module: Audit Logging (FR-011) — Consolidation Pass

```
By this point, every prior module (checklist generation, assignment, status 
changes, reminders, issue reporting, Jira sync, sign-off generation, sign-off 
decisions) should already be writing to audit_logs individually — this prompt is 
a verification and query-surface pass, not new write logic.

Tasks:
1. Grep the whole backend for every place we insert into audit_logs (from 
   Prompts 9-15) and list them in a table: action name, trigger, actor 
   (user or system/null). Confirm no state-changing action is missing an audit 
   entry — cross-check this list against FR-011's requirement: "approval 
   history, timestamps, checklist completion records, and issue resolution 
   history" — if you find a gap, add the missing log call, don't just note it.
2. GET /api/v1/audit-logs — role: admin, business_owner (business_owner needs 
   this for the auditability the PRD emphasizes as the whole point of the 
   system). Filterable by entity_type, entity_id, action, date range. Paginated 
   (don't return unbounded results).
3. Confirm audit_logs rows are never updated or deleted anywhere in the codebase 
   — grep for any UPDATE/DELETE against this table and remove it if found; this 
   table must be append-only to be a credible audit trail.
4. Simple admin-facing audit log viewer screen: filterable table, no edit 
   capability (reinforcing the append-only principle in the UI too).

Show me the completeness table from step 1, the query endpoint, and the viewer 
screen.
```

---

## Prompt 17 — Error Handling & Resilience Hardening

```
The PRD marks almost all failure-mode behavior as "Not Specified" (Section 25) — 
this prompt makes those decisions concretely, module by module, rather than 
leaving inconsistent ad-hoc error handling scattered across what we built in 
Prompts 8-15.

For each module below, implement the stated behavior exactly:
- BRD Processing (Prompt 8): unparseable file -> brds.status='failed', 422 
  response with the parse error message, file stays stored for manual 
  inspection, not deleted.
- AI Checklist Generator (Prompt 9): already specified (retry once, then fail 
  loudly) — verify it's implemented as described, fix if not.
- Reminder Engine (Prompt 11): already specified (log + retry next cycle) — 
  verify, add a max-retry-count-then-alert-admin path if not already present 
  (after 5 failed attempts for one item, write an audit_logs entry 
  action='reminder.failed_repeatedly' so it's at least visible somewhere).
- Jira Integration (Prompt 12/13): already specified (keep local record, mark 
  sync failed) — add a manual "Retry Jira Sync" admin action: 
  POST /api/v1/issues/:id/retry-jira-sync.
- Sign-off Generator (Prompt 14): if Gemini fails entirely (not just invalid 
  JSON, but network/5xx failure), leave signoffs unset, return 502, let pm_ba 
  retry manually — no auto-retry loop needed here since it's a manual trigger 
  action already.
- Global: any uncaught error in a route handler should never leak a raw stack 
  trace or raw DB error message to the client in production — route it through 
  the central error middleware from Prompt 4, log full details server-side, 
  return a generic message + an error code the frontend can map to user-facing 
  copy.

Show me the diffs for each module and a short table confirming what happens on 
failure for every external dependency (Gemini, Jira, Brevo, Firebase, Postgres, 
Redis) — one row each, so I can see there's no remaining silent-failure gap.
```

---

## Prompt 18 — Security Pass

```
The PRD's Section 24 leaves encryption, secrets management, and rate limiting 
"Not Specified." Implement concrete, reasonable defaults for an internal 
enterprise tool handling business-approval data:

1. Rate limiting: add express-rate-limit on all /api/v1 routes (generous limit, 
   e.g. 300 req/15min per IP) and a stricter limit specifically on the 
   sign-off decision endpoint (Prompt 15) and the Gemini-calling endpoints 
   (Prompts 9, 14) to prevent runaway API cost from abuse/bugs (e.g. 10 
   req/hour per user on those two).
2. Secrets: confirm nothing from .env is ever logged (check the pino logger 
   config from Prompt 4 redacts req.headers.authorization and any API key 
   fields), confirm .env is gitignored, confirm no API keys appear in any 
   frontend bundle (Gemini/Jira/Brevo calls must only ever happen server-side — 
   audit the frontend code for any accidental direct external API calls and fix 
   if found).
3. Input sanitization: confirm every route using the zod/joi validation from 
   Prompt 4 actually has a schema attached — list any route that doesn't and add 
   one.
4. HTTPS/transport: for production docker-compose, note that TLS termination 
   should happen at a reverse proxy (nginx/Caddy) in front of this stack — add a 
   basic nginx service to the production compose file with a placeholder cert 
   mount, and explain in a comment that real certs (e.g. via Let's Encrypt) are 
   an infra decision outside this repo's scope.
5. SQL injection: confirm every DB query uses parameterized queries/the query 
   builder — grep for any raw string-concatenated SQL and fix if found.

Show me the rate-limit config, the logging redaction config, the audit results 
from steps 3 and 5, and the nginx addition to docker-compose.
```

---

## Prompt 19 — Testing Suite

```
The PRD's testing strategy section is entirely "Not Specified" — build a 
pragmatic baseline given this is a coordination tool where the business logic 
correctness (state machines, BR-001/BR-002 gates) matters more than UI polish.

1. Backend unit tests (Jest or Vitest — match whatever's already configured, or 
   pick Jest if nothing exists): 
   - State transition validation logic from Prompt 10 (test every legal and 
     illegal transition explicitly).
   - BR-001 guard clause from Prompt 14 (test it blocks generation when items 
     are incomplete/blocked, when issues are open, and allows it when both 
     conditions are met).
   - BR-002 role check from Prompt 15 (test business_owner succeeds, pm_ba and 
     admin get 403).
   - Gemini response parsing/validation logic from Prompt 9 (test valid JSON, 
     malformed JSON, JSON wrapped in markdown fences, JSON missing required 
     fields — mock the Gemini API call, don't hit the real API in tests).
2. Backend integration tests: spin up a test Postgres (docker or in-memory), run 
   the full BRD-upload -> checklist-generate (mocked Gemini) -> assign -> 
   complete -> signoff-generate (mocked Gemini) -> approve flow end to end, 
   asserting the final audit_logs trail matches what's expected.
3. Frontend: component tests for the RequireRole wrapper (Prompt 7) and the 
   status-transition dropdown (Prompt 10) using React Testing Library — these 
   are the two places a UI bug would let someone do something the state machine 
   should prevent.
4. Add a `test` script and wire a GitHub Actions (or equivalent, match what's in 
   the repo) CI workflow that runs backend + frontend tests on every push.

Do not aim for 100% coverage — prioritize the business-rule-critical paths listed 
above over exhaustive UI snapshot testing.

Show me the test files for items 1 and 2 in full, and the CI workflow file.
```

---

## Prompt 20 — Production Docker Compose & Deployment Finalization

```
Finalize the deployment configuration, building on the dev setup from Prompt 1 
and the nginx addition from Prompt 18.

1. Production docker-compose.yml: multi-stage Dockerfiles (build stage + slim 
   runtime stage) for backend and frontend, frontend built as static assets 
   served via nginx (not the dev server), backend running node directly (no 
   nodemon), postgres and redis with named volumes for persistence, all secrets 
   sourced from env, never hardcoded.
2. A migration-run step: document (in a DEPLOY.md) that migrations must be run 
   explicitly before/during deploy (e.g. `docker compose run --rm backend npm run 
   migrate`) — do not auto-run migrations on every container start, that's 
   risky for a shared production DB.
3. DEPLOY.md covering: required env vars (reference .env.example from Prompt 1), 
   how to run migrations, how to seed the first admin user (since Prompt 5 says 
   no self-service admin signup — document the one-time manual step, e.g. a 
   small seed script or direct SQL, to create the first admin), backup guidance 
   for the Postgres volume, and log locations.
4. A README.md update summarizing the whole system: the 4 roles, the core 
   workflow (Section 13 of the PRD, condensed), the tech stack, and a link to 
   DEPLOY.md.

This is the final prompt in the sequence — after this, walk through the PRD's 
Section 31 Acceptance Criteria Summary table with me one row at a time and 
confirm which are genuinely done vs. still open, rather than assuming everything 
is complete.
```

---

## Notes on what's intentionally left out of this sequence

These PRD gaps were deliberately **not** resolved above because guessing at them risks building the wrong thing — raise them with your actual stakeholder (or decide yourself) before or during Prompt 9/12/14, not as an afterthought:

- Exact numeric KPI targets (§5) — doesn't block building anything, purely a reporting/dashboard nice-to-have later
- Full RBAC matrix beyond what each prompt above needed to enforce (§17) — the prompts above only lock down what's directly evidenced in the PRD; extend `requireRole` calls as you discover more restrictions you actually want
- Compliance/regulatory framework (§8) — if this is coursework/portfolio, likely N/A; if this becomes real, don't skip it
- Log retention period (§32.18) — audit_logs currently has no retention/deletion job at all, which is safe by default but will grow unbounded — revisit once you have real usage volume
