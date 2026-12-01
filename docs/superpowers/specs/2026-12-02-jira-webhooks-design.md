# Jira Webhooks — Design (short)

Date: 2026-12-02 · Status: Draft for approval · Builds on `feature/projects-access-signoff`

## Intent
Jira tells UATPilot the moment a UAT issue changes, instead of UATPilot asking every 10 minutes. Resolutions reach testers (retest notice) and unblock sign-off within seconds. UATPilot runs on a public HTTPS domain; Jira is Jira Cloud.

## Goals / non-goals / anti-goals
- **Goals:** signed webhook endpoint; status changes flow through the existing `issueService` resolution path; a slow reconciliation poll as a safety net; admins can see the webhook working.
- **Non-goals:** auto-registering webhooks in Jira (manual, documented); syncing comments/assignee/priority from Jira; multiple Jira sites.
- **Anti-goals:** accepting unsigned or forged calls; an out-of-order or duplicate delivery undoing a newer status; a missed delivery leaving an issue (and its sign-off) stuck forever.

## Approaches (user picked A)
| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Webhooks primary + reconciliation poll every 6 h + manual registration | Small extra code; nothing gets stuck if Jira drops an event |
| B | Webhooks only | Simplest; one missed delivery blocks sign-off until manual triage |
| C | A, plus UATPilot registers the webhook via Jira API | Needs admin-scoped token and sync code for a one-time step |

## Design
**Endpoint** `POST /api/v1/webhooks/jira` (no user auth; mounted *before* the general per-IP rate limiter, which Jira's shared IPs would trip; own limiter 600 req/min).
- **Signature:** Jira Cloud signs with the webhook's secret: header `X-Hub-Signature: sha256=<hex HMAC-SHA256 of the raw body>`. Verify with `crypto.timingSafeEqual` against `JIRA_WEBHOOK_SECRET`. Raw body captured via `express.json({ verify })`.
  - Secret not configured → **503** (endpoint disabled; never accept unsigned). Bad/missing signature → **401**.
- **Events handled:** `jira:issue_updated`, `jira:issue_deleted`. Anything else → 200 `ignored`.
- **Matching:** by `issue.key` = `issues.jira_issue_key`. Unknown key → 200 `ignored` (Jira may send non-UAT issues if the JQL filter is broad).
- **Duplicates:** Jira keeps `X-Atlassian-Webhook-Identifier` the same across retries. It's stored (unique) on the delivery log; a repeat → 200 `duplicate`, no processing.
- **Ordering:** new column `issues.jira_last_event_at`. An event whose `timestamp` ≤ stored value is ignored (`stale`); otherwise processed and the column updated.
- **Status change** (`issue.fields.status.name` + `statusCategory.key`) → existing `syncIssueStatusFromJira`, so resolution/close uses `resolveIssue` (reopen item only when no other open issues, retest notice).
- **Reopened in Jira** *(my call)*: resolved/closed → open/in-progress sets the issue back to open, puts its checklist item back to `issue_raised` and runs the checklist lock (a waiting sign-off is withdrawn; an approved checklist is left alone and the event is logged). Reason: an open issue must block sign-off.
- **Deleted in Jira** *(my call)*: the UATPilot issue stays open (its Jira key kept for history), `jira_sync_status = 'deleted'`, audit entry, and the project PM gets an in-app notice to resolve it manually. Reason: deleting a ticket isn't evidence the problem was fixed.
- Processing errors → **500** so Jira retries; success → 200 quickly (all work is a few queries).

**Delivery log** — new table `webhook_deliveries (id, source, delivery_id unique-nullable, event, issue_key, outcome, error, received_at)`, outcomes `processed | ignored | stale | duplicate | rejected | failed`. A `failed` delivery doesn't block Jira's retry of the same identifier (only `processed`/`ignored`/`stale` count as done). Rows older than 30 days are pruned by the reconciliation job. Signature failures are logged as `rejected` without the payload.

**Safety-net poll** — `issueMonitorService` default interval becomes **6 hours** (`JIRA_POLL_INTERVAL_MS` still overrides). Failed-creation retry stays every 30 min.

**Admin visibility** — `GET /api/v1/webhooks/jira/status` (admin): `{ secretConfigured, lastDelivery: { event, issueKey, outcome, receivedAt } | null, last24h: { processed, ignored, rejected, failed } }`. The admin Integrations page shows the URL to paste (`<origin>/api/v1/webhooks/jira`), whether the secret is set, last delivery, and setup steps:
Jira → Settings → System → WebHooks → Create: URL above, Secret = `JIRA_WEBHOOK_SECRET`, events *Issue updated* and *Issue deleted*, JQL `project = <JIRA_PROJECT_KEY> AND labels = <JIRA_UAT_LABEL>`.

**Config/docs** — add `JIRA_WEBHOOK_SECRET` to `.env.example`/DEPLOY.md/compose; fix `.env.example` `JIRA_API_EMAIL` → `JIRA_EMAIL` (code reads `JIRA_EMAIL`).

## Testing
Integration tests (real Postgres): valid signature → status synced and retest notice; same delivery id twice → processed once; bad signature → 401 and nothing changed; secret unset → 503; unknown key → ignored; stale timestamp → ignored; reopen → item `issue_raised` and ready sign-off withdrawn; delete → stays open, PM notified; general rate limiter not applied; status endpoint admin-only. Unit: signature verification incl. wrong length/garbage header.

## Left to the builder
Exact limiter numbers within reason; Integrations page layout; delivery-log query shape.
