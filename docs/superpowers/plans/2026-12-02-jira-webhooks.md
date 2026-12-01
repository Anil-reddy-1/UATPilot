# Jira Webhooks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Receive signed Jira Cloud webhooks so UAT issue status changes reach UATPilot within seconds, keeping a 6-hour reconciliation poll as a safety net.

**Architecture:** A public `POST /api/v1/webhooks/jira` route (mounted before the per-IP limiter) verifies `X-Hub-Signature` (HMAC-SHA256 of the raw body), records each delivery in `webhook_deliveries` (dedupe by `X-Atlassian-Webhook-Identifier`), drops stale events by comparing the payload `timestamp` with `issues.jira_last_event_at`, and hands status changes to `issueService` (existing resolve path; new reopen and Jira-deletion paths).

**Tech Stack:** Node 20 / Express 5, Postgres (node-pg-migrate), Jest + supertest; React + TS + shadcn (admin page).

**Spec:** `docs/superpowers/specs/2026-12-02-jira-webhooks-design.md`

## Global Constraints

- Migration number **021**.
- Signature header `X-Hub-Signature: sha256=<hex>`; compare with `crypto.timingSafeEqual`; secret env `JIRA_WEBHOOK_SECRET`.
- Secret unset → **503**; bad/missing signature → **401**; processing error → **500** (Jira retries); handled/ignored/stale/duplicate → **200**.
- Delivery outcomes exactly: `processed | ignored | stale | duplicate | rejected | failed`. Only `processed | ignored | stale` count as done for dedupe.
- Safety-net poll default **6 h** (`JIRA_POLL_INTERVAL_MS` overrides). Delivery rows older than **30 days** pruned.
- Webhook limiter: 600 requests / minute per IP; the general 300/15 min limiter must not apply to this route.
- Jira status category keys: `new | indeterminate | done`.

## Review Focus

1. **Body parsed before verification** — if the raw body isn't the exact bytes Jira signed (e.g. re-serialised JSON), every real delivery fails with 401. Test in Task 3 signs a payload with non-canonical spacing.
2. **Jira retries a `failed` delivery** — the second attempt must be processed, not swallowed as `duplicate`. Test in Task 3.
3. **Event for an issue whose checklist is approved** — reopen must not unlock or edit a signed-off checklist (log only). Test in Task 2.
4. **Payload missing fields** (`issue` absent, no `status`) — 200 `ignored`, never 500. Test in Task 3.
5. **Huge or garbage `X-Hub-Signature`** (wrong length, non-hex) — 401, no exception from `timingSafeEqual`. Test in Task 1.

---

## File Structure

- Create: `backend/migrations/021_jira-webhooks.js`, `backend/src/services/jiraWebhookSignature.js`, `backend/src/models/webhookDeliveryModel.js`, `backend/src/services/jiraWebhookService.js`, `backend/src/controller/jiraWebhookController.js`, `backend/src/routes/webhook.routes.js`
- Modify: `backend/src/app.js`, `backend/src/middleware/rateLimiter.js`, `backend/src/services/issueService.js`, `backend/src/services/issueMonitorService.js`, `backend/src/config/env.js`, `backend/.env.example`, `docker-compose*.yaml` (env passthrough), `frontend/src/utils/api.ts`, `frontend/src/pages/admin/Integrations.tsx`, `DEPLOY.md`, `README.md`
- Tests: `backend/test/unit/jiraWebhookSignature.test.js`, `backend/test/integration/jiraReopenDelete.test.js`, `backend/test/integration/jiraWebhook.test.js`

---

### Task 1: Signature verification + migration 021

**Files:** Create `src/services/jiraWebhookSignature.js`, `migrations/021_jira-webhooks.js`, `test/unit/jiraWebhookSignature.test.js`

**Interfaces:**
- Produces `verifyJiraSignature(rawBody: Buffer, header: string | undefined, secret: string): boolean`.
- Produces schema: `issues.jira_last_event_at timestamptz null`; table `webhook_deliveries(id uuid pk, source text not null, delivery_id text null, event text null, issue_key text null, outcome text not null, error text null, received_at timestamptz default now())`, unique index on `(source, delivery_id) WHERE delivery_id IS NOT NULL AND outcome IN ('processed','ignored','stale')`, index on `received_at`.

- [ ] **Step 1: Unit tests**
```js
const sign = (body, secret) => 'sha256=' + crypto.createHmac('sha256', secret).update(body).digest('hex');
test('valid signature → true', ...);            // Buffer.from('{"a":1}'), 's3cret'
test('signed with another secret → false', ...);
test('body changed by one byte → false', ...);
test.each([undefined, '', 'sha256=', 'sha1=abcd', 'sha256=zz', 'sha256=' + 'a'.repeat(10000)])('bad header %p → false (no throw)', ...); // Review Focus #5
test('empty secret → false', ...);
```
- [ ] **Step 2: Run, verify FAIL** — `npx jest test/unit/jiraWebhookSignature.test.js` → module not found.
- [ ] **Step 3: Implement** — strip `sha256=`, require `/^[0-9a-f]{64}$/i`, compare equal-length buffers with `timingSafeEqual`. Write migration 021 (up + down).
- [ ] **Step 4: Run, verify PASS**; run full backend suite (globalSetup applies 021 to the test DB).
- [ ] **Step 5: Commit** — also commit the spec and this plan; `git commit -m "feat: Jira webhook signature verification and delivery schema"`

---

### Task 2: Reopen and Jira-deletion handling in `issueService`

**Files:** Modify `src/services/issueService.js`; Test `test/integration/jiraReopenDelete.test.js`

**Interfaces:**
- Consumes: existing `syncIssueStatusFromJira(issueId, jiraStatus, jiraStatusCategory)`, `checklistLock.assertChecklistEditable`.
- Produces:
  - `syncIssueStatusFromJira` gains a reopen branch: when the issue was `resolved|closed` and the new internal status is `open|assigned` → update issue, then if its item is not `issue_raised` set it to `issue_raised` **after** `assertChecklistEditable(checklistId, { actor: null, reason: 'Jira issue <KEY> was reopened' })`. If that throws 409 (approved), leave the item untouched and write audit `issue.reopened_after_signoff`. Always audit `issue.reopened`.
  - `markIssueDeletedInJira(issueId): Promise<Issue>` — sets `jira_sync_status = 'deleted'` (status unchanged), audit `issue.jira_deleted`, in-app notice to the project PM (type `jira_issue_deleted`, message tells them to resolve it in UATPilot). Idempotent.

- [ ] **Step 1: Tests**
```js
test('resolved → reopened in Jira: issue open, item issue_raised, ready sign-off withdrawn', ...);
test('reopen on an approved checklist: issue open, item and sign-off untouched, audit issue.reopened_after_signoff', ...); // Review Focus #3
test('open → in progress stays a status update (no item change)', ...);
test('markIssueDeletedInJira: status unchanged, jira_sync_status deleted, PM notified once even if called twice', ...);
```
- [ ] **Step 2: FAIL. Step 3: Implement. Step 4: PASS + full suite.**
- [ ] **Step 5: Commit** — `feat: handle Jira reopen and deletion for UAT issues`

---

### Task 3: Webhook endpoint

**Files:** Create `src/models/webhookDeliveryModel.js`, `src/services/jiraWebhookService.js`, `src/controller/jiraWebhookController.js`, `src/routes/webhook.routes.js`; Modify `src/app.js`, `src/middleware/rateLimiter.js`, `src/config/env.js`; Test `test/integration/jiraWebhook.test.js`

**Interfaces:**
- Consumes Task 1 `verifyJiraSignature`, Task 2 functions, `issueModel` lookup by key (add `findIssueByJiraKey(key)` if missing).
- Produces:
  - `config.jira.webhookSecret` from `JIRA_WEBHOOK_SECRET`.
  - `app.use(express.json({ verify: (req, _res, buf) => { req.rawBody = buf; } }))` (replaces the plain parser).
  - `webhook.routes.js` mounted at `/api/v1/webhooks` **above** `app.use("/api/v1", generalApiLimiter)`; `rateLimiter.jiraWebhookLimiter` (IP-keyed, 600/min).
  - `webhookDeliveryModel`: `isDone(source, deliveryId): Promise<boolean>`, `record({ source, deliveryId, event, issueKey, outcome, error }): Promise<void>`, `pruneOlderThan(days): Promise<number>`, `summary(source): Promise<{ lastDelivery, last24h }>`.
  - `jiraWebhookService.handle(payload): Promise<{ outcome: 'processed'|'ignored'|'stale', issueKey?: string }>`:
    - no `issue.key` or unsupported `webhookEvent` → `ignored`; unknown key → `ignored`;
    - `payload.timestamp` (ms) ≤ `jira_last_event_at` → `stale`;
    - `jira:issue_deleted` → `markIssueDeletedInJira`;
    - `jira:issue_updated` with `issue.fields.status` → `syncIssueStatusFromJira(id, status.name, status.statusCategory.key)`; no status → `ignored`;
    - on processed/stale-check pass, set `jira_last_event_at = to_timestamp(timestamp/1000)`.
  - Controller order: secret unset → 503 (record nothing); signature invalid → record `rejected` (no payload) + 401; `isDone(delivery id)` → record `duplicate` + 200; `handle()` → record outcome + 200 `{ outcome }`; throw → record `failed` with message + 500.

- [ ] **Step 1: Tests** (sign with `JIRA_WEBHOOK_SECRET` set in `beforeAll`; post raw strings via `.set('Content-Type','application/json').send(rawString)`)
```js
test('resolved event with valid signature → 200 processed, issue resolved, tester retest notice', ...);
test('payload with non-canonical JSON spacing still verifies', ...);             // Review Focus #1
test('bad signature → 401, issue unchanged, delivery recorded as rejected', ...);
test('secret unset → 503', ...);
test('unknown issue key → 200 ignored', ...);
test('missing issue / missing status → 200 ignored', ...);                       // Review Focus #4
test('older timestamp than last processed → 200 stale, status unchanged', ...);
test('same delivery id twice → second is duplicate, processed once', ...);
test('a delivery that failed is processed when Jira retries the same id', ...);   // Review Focus #2 (force failure once via jest.spyOn(issueService, 'syncIssueStatusFromJira'))
test('jira:issue_deleted → issue stays open, PM notified', ...);
test('320 requests in a burst are not blocked by the general limiter', ...);
```
- [ ] **Step 2: FAIL. Step 3: Implement. Step 4: PASS + full suite.**
- [ ] **Step 5: Commit** — `feat: signed Jira webhook endpoint with dedupe and ordering`

---

### Task 4: Safety-net poll, pruning, status endpoint

**Files:** Modify `src/services/issueMonitorService.js`, `src/routes/webhook.routes.js`, `src/controller/jiraWebhookController.js`; Test: extend `test/integration/jiraWebhook.test.js`

**Interfaces:**
- Produces: default `POLL_INTERVAL_MS = 6 * 60 * 60 * 1000`; each poll run also calls `webhookDeliveryModel.pruneOlderThan(30)`; `GET /api/v1/webhooks/jira/status` (authenticate + `requireRole('admin')`) → `{ secretConfigured: boolean, pollIntervalMinutes: number, lastDelivery: { event, issueKey, outcome, receivedAt } | null, last24h: { processed, ignored, stale, duplicate, rejected, failed } }`.

- [ ] **Step 1: Tests** — status endpoint: admin 200 with correct counts after two deliveries; pm_ba 403; `pruneOlderThan(30)` deletes a row back-dated 31 days and keeps a fresh one; `getMonitorStatus().pollIntervalMinutes === 360` with env unset.
- [ ] **Step 2: FAIL. Step 3: Implement. Step 4: PASS + full suite.**
- [ ] **Step 5: Commit** — `feat: 6-hour Jira reconciliation, delivery pruning, webhook status endpoint`

---

### Task 5: Admin Integrations UI + config/docs

**Files:** Modify `frontend/src/utils/api.ts` (`getJiraWebhookStatus()`), `frontend/src/pages/admin/Integrations.tsx`, `backend/.env.example`, `docker-compose.yaml`, `docker-compose.prod.yaml`, `DEPLOY.md`, `README.md`; Test `frontend/src/test/JiraWebhookPanel.test.tsx` (extract `src/components/JiraWebhookPanel.tsx`)

**Interfaces:**
- `JiraWebhookPanel` renders: webhook URL `${window.location.origin}/api/v1/webhooks/jira` with a copy button; "Secret configured" or a warning naming `JIRA_WEBHOOK_SECRET`; last delivery (time, issue key, outcome) or "No deliveries yet"; 24-hour counts; numbered setup steps (this *is* a sequence): Jira → Settings → System → WebHooks → Create; paste URL; Secret = same value as `JIRA_WEBHOOK_SECRET`; events *Issue updated*, *Issue deleted*; JQL `project = <key> AND labels = <label>`.
- `.env.example`: `JIRA_API_EMAIL` → `JIRA_EMAIL`; add `JIRA_WEBHOOK_SECRET=` with a generation hint (`openssl rand -hex 32`). Compose files pass `JIRA_WEBHOOK_SECRET` through.

- [ ] **Step 1: Vitest** — shows warning when `secretConfigured=false`; shows last delivery outcome; copy button writes the URL (mock `navigator.clipboard.writeText`).
- [ ] **Step 2: FAIL. Step 3: Implement. Step 4: PASS** (`Set-Location E:\UATPilot\frontend; npx vitest --run`), `npm run build`.
- [ ] **Step 5: Commit** — `feat(ui): Jira webhook setup and status on the Integrations page; docs`

---

### Task 6: Final verification

- [ ] Backend `npx jest --forceExit` (with `TEST_DATABASE_URL`) → all PASS; frontend vitest + build → PASS.
- [ ] `docker compose up -d --build api` → log shows migration 021 applied; `curl -X POST localhost:5000/api/v1/webhooks/jira -d '{}' -H 'Content-Type: application/json'` → 503 when secret unset, 401 when set without signature.
- [ ] A locally signed request (Node one-liner using the dev secret) → 200 with `{ outcome: "ignored" }` for an unknown key (the dev DB has no Jira-linked issues), proving signature + routing work end to end in the container.
