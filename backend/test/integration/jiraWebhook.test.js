const crypto = require('crypto');
const { mockAuth } = require('../helpers/auth');
mockAuth();

const request = require('supertest');
const app = require('../../src/app');
const config = require('../../src/config/env');
const issueService = require('../../src/services/issueService');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { createUser, createProject, createBrdChain, createIssue } = require('../helpers/fixtures');

const SECRET = 'test-webhook-secret';
const URL = '/api/v1/webhooks/jira';
let pm, bu, project, chain, issue;
let deliveryCounter = 0;

const sign = (raw, secret = SECRET) => 'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex');
const payload = ({ key = 'UAT-1', event = 'jira:issue_updated', status = 'Done', category = 'done', timestamp = Date.now() } = {}) => ({
  timestamp,
  webhookEvent: event,
  issue: { key, fields: { status: { name: status, statusCategory: { key: category } } } },
});
const deliver = (body, { raw, signature, deliveryId } = {}) => {
  const text = raw ?? JSON.stringify(body);
  return request(app)
    .post(URL)
    .set('Content-Type', 'application/json')
    .set('X-Hub-Signature', signature ?? sign(text))
    .set('X-Atlassian-Webhook-Identifier', deliveryId ?? `d-${++deliveryCounter}`)
    .send(text);
};
const deliveries = async () => (await pool.query('SELECT * FROM webhook_deliveries ORDER BY received_at')).rows;
const issueRow = async () => (await pool.query('SELECT * FROM issues WHERE id = $1', [issue.id])).rows[0];

beforeEach(async () => {
  config.jira.webhookSecret = SECRET;
  await resetDb();
  pm = await createUser('pm_ba');
  bu = await createUser('business_user');
  project = await createProject({ pm, members: [bu] });
  chain = await createBrdChain({ project, assignee: bu, itemCount: 1 });
  await pool.query(`UPDATE checklist_items SET status = 'issue_raised' WHERE id = $1`, [chain.items[0].id]);
  issue = await createIssue({ item: chain.items[0], reporter: bu, jiraIssueKey: 'UAT-1' });
});

afterAll(closeDb);

test('resolved event with a valid signature → processed, issue resolved, tester asked to retest', async () => {
  const res = await deliver(payload());
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ outcome: 'processed' });
  expect((await issueRow()).status).toBe('resolved');
  const notes = await pool.query(`SELECT * FROM notifications WHERE user_id = $1 AND type = 'retesting_required'`, [bu.id]);
  expect(notes.rows).toHaveLength(1);
  expect((await deliveries()).map((d) => d.outcome)).toEqual(['processed']);
});

test('signature is checked against the exact bytes received (Review Focus #1)', async () => {
  const raw = `{ "timestamp": ${Date.now()},\n  "webhookEvent": "jira:issue_updated",\n  "issue": {"key":"UAT-1","fields":{"status":{"name":"Done","statusCategory":{"key":"done"}}}} }`;
  const res = await deliver(null, { raw });
  expect(res.status).toBe(200);
  expect((await issueRow()).status).toBe('resolved');
});

test('bad signature → 401, nothing changed, delivery recorded as rejected', async () => {
  const res = await deliver(payload(), { signature: sign('something else') });
  expect(res.status).toBe(401);
  expect((await issueRow()).status).toBe('open');
  const [d] = await deliveries();
  expect(d).toMatchObject({ outcome: 'rejected', issue_key: null });
});

test('secret not configured → 503', async () => {
  config.jira.webhookSecret = '';
  const res = await deliver(payload());
  expect(res.status).toBe(503);
  expect((await issueRow()).status).toBe('open');
});

test('unknown issue key → ignored', async () => {
  const res = await deliver(payload({ key: 'OTHER-9' }));
  expect(res.body).toMatchObject({ outcome: 'ignored' });
});

test('missing issue or status → ignored, never 500 (Review Focus #4)', async () => {
  expect((await deliver({ webhookEvent: 'jira:issue_updated', timestamp: Date.now() })).body.outcome).toBe('ignored');
  const noStatus = { webhookEvent: 'jira:issue_updated', timestamp: Date.now(), issue: { key: 'UAT-1', fields: {} } };
  const res = await deliver(noStatus);
  expect(res.status).toBe(200);
  expect(res.body.outcome).toBe('ignored');
  expect((await deliver({ webhookEvent: 'comment_created', timestamp: Date.now() })).body.outcome).toBe('ignored');
});

test('an older event than the last one applied → stale, status unchanged', async () => {
  const now = Date.now();
  await deliver(payload({ status: 'In Progress', category: 'indeterminate', timestamp: now }));
  const res = await deliver(payload({ status: 'To Do', category: 'new', timestamp: now - 60000 }));
  expect(res.body.outcome).toBe('stale');
  expect((await issueRow()).status).toBe('assigned');
});

test('same delivery id twice → processed once, second is duplicate', async () => {
  const first = await deliver(payload(), { deliveryId: 'same-1' });
  const second = await deliver(payload(), { deliveryId: 'same-1' });
  expect(first.body.outcome).toBe('processed');
  expect(second.status).toBe(200);
  expect(second.body.outcome).toBe('duplicate');
  const notes = await pool.query(`SELECT * FROM notifications WHERE user_id = $1 AND type = 'retesting_required'`, [bu.id]);
  expect(notes.rows).toHaveLength(1);
});

test('a delivery that failed is processed when Jira retries it (Review Focus #2)', async () => {
  const real = issueService.syncIssueStatusFromJira;
  const spy = jest.spyOn(issueService, 'syncIssueStatusFromJira').mockImplementationOnce(async () => {
    throw new Error('database hiccup');
  });
  const body = payload();
  const first = await deliver(body, { deliveryId: 'retry-1' });
  expect(first.status).toBe(500);
  spy.mockImplementation(real);
  const retry = await deliver(body, { deliveryId: 'retry-1' });
  expect(retry.body.outcome).toBe('processed');
  expect((await issueRow()).status).toBe('resolved');
  expect((await deliveries()).map((d) => d.outcome)).toEqual(['failed', 'processed']);
  spy.mockRestore();
});

test('jira:issue_deleted → issue stays open and the PM is told', async () => {
  const res = await deliver(payload({ event: 'jira:issue_deleted' }));
  expect(res.body.outcome).toBe('processed');
  expect(await issueRow()).toMatchObject({ status: 'open', jira_sync_status: 'deleted' });
  const notes = await pool.query(`SELECT * FROM notifications WHERE user_id = $1 AND type = 'jira_issue_deleted'`, [pm.id]);
  expect(notes.rows).toHaveLength(1);
});

test('a burst of 320 deliveries is not blocked by the general API limiter', async () => {
  for (let i = 0; i < 320; i++) {
    const res = await deliver(payload({ key: 'NOPE-1' }), { signature: 'sha256=bad' });
    expect(res.status).toBe(401);
  }
});

describe('status, pruning and safety-net poll', () => {
  const { bearer } = require('../helpers/auth');
  const webhookDeliveryModel = require('../../src/models/webhookDeliveryModel');
  const issueMonitorService = require('../../src/services/issueMonitorService');

  test('admin sees secret state, last delivery and 24h counts; PM gets 403', async () => {
    const admin = await createUser('admin');
    await deliver(payload());
    await deliver(payload(), { signature: 'sha256=bad' });

    const res = await request(app).get(`${URL}/status`).set('Authorization', bearer(admin));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      secretConfigured: true,
      pollIntervalMinutes: 360,
      last24h: { processed: 1, rejected: 1, ignored: 0, stale: 0, duplicate: 0, failed: 0 },
    });
    expect(res.body.data.lastDelivery.outcome).toBe('rejected');
    expect(res.body.data.jql).toBe(`project = ${config.jira.projectKey} AND labels = "${config.jira.uatLabel}"`);

    expect((await request(app).get(`${URL}/status`).set('Authorization', bearer(pm))).status).toBe(403);
  });

  test('pruneOlderThan(30) removes old rows and keeps recent ones', async () => {
    await webhookDeliveryModel.record({ source: 'jira', outcome: 'ignored' });
    await pool.query(
      `INSERT INTO webhook_deliveries (source, outcome, received_at) VALUES ('jira', 'ignored', now() - interval '31 days')`
    );
    expect(await webhookDeliveryModel.pruneOlderThan(30)).toBe(1);
    expect((await deliveries()).length).toBe(1);
  });

  test('safety-net poll defaults to every 6 hours', () => {
    expect(issueMonitorService.getMonitorStatus().pollIntervalMinutes).toBe(360);
  });
});

describe('review fixes', () => {
  const checklistModel = require('../../src/models/checklistModel');
  const issueModel = require('../../src/models/issueModel');
  const { createSignoff } = require('../helpers/fixtures');
  const itemStatus = async () =>
    (await pool.query('SELECT status FROM checklist_items WHERE id = $1', [chain.items[0].id])).rows[0].status;
  const retestNotices = async () =>
    (await pool.query(`SELECT * FROM notifications WHERE user_id = $1 AND type = 'retesting_required'`, [bu.id])).rows;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  test('#1a resolve fails half-way; Jira retry still reopens the item and notifies the tester', async () => {
    const spy = jest.spyOn(checklistModel, 'findChecklistItemById').mockRejectedValueOnce(new Error('db blip'));
    const body = payload();
    expect((await deliver(body, { deliveryId: 'half-1' })).status).toBe(500);
    spy.mockRestore();
    expect((await issueRow()).status).toBe('resolved'); // status was written before the failure
    const retry = await deliver(body, { deliveryId: 'half-1' });
    expect(retry.body.outcome).toBe('processed');
    expect(await itemStatus()).toBe('in_progress');
    expect(await retestNotices()).toHaveLength(1);
  });

  test('#1b reopen fails half-way; Jira retry still blocks sign-off', async () => {
    await pool.query(`UPDATE issues SET status = 'resolved', jira_status = 'Done' WHERE id = $1`, [issue.id]);
    await pool.query(`UPDATE checklist_items SET status = 'completed', completed_at = now() WHERE id = $1`, [chain.items[0].id]);
    const s = await createSignoff({ checklist: chain.checklist, status: 'ready' });
    const spy = jest.spyOn(checklistModel, 'findChecklistItemById').mockRejectedValueOnce(new Error('db blip'));
    const body = payload({ status: 'Reopened', category: 'new' });
    expect((await deliver(body, { deliveryId: 'half-2' })).status).toBe(500);
    spy.mockRestore();
    expect((await deliver(body, { deliveryId: 'half-2' })).body.outcome).toBe('processed');
    expect(await itemStatus()).toBe('issue_raised');
    expect((await pool.query('SELECT status FROM signoffs WHERE id = $1', [s.id])).rows[0].status).toBe('draft');
  });

  test('#2 two quick changes applied in Jira order even when the older one is slow', async () => {
    const real = issueService.syncIssueStatusFromJira;
    const spy = jest.spyOn(issueService, 'syncIssueStatusFromJira').mockImplementation(async (id, name, cat) => {
      if (name === 'In Progress') await sleep(200);
      return real(id, name, cat);
    });
    const t = Date.now();
    const older = deliver(payload({ status: 'In Progress', category: 'indeterminate', timestamp: t }));
    await sleep(30);
    const newer = deliver(payload({ status: 'Done', category: 'done', timestamp: t + 1000 }));
    await Promise.all([older, newer]);
    spy.mockRestore();
    const row = await issueRow();
    expect(row.status).toBe('resolved');
    expect(new Date(row.jira_last_event_at).getTime()).toBe(t + 1000);
  });

  test('#3 two simultaneous copies of one delivery are processed once', async () => {
    const real = issueService.syncIssueStatusFromJira;
    const spy = jest.spyOn(issueService, 'syncIssueStatusFromJira').mockImplementation(async (...a) => {
      await sleep(150);
      return real(...a);
    });
    const body = payload();
    const [a, b] = await Promise.all([deliver(body, { deliveryId: 'twin-1' }), deliver(body, { deliveryId: 'twin-1' })]);
    spy.mockRestore();
    expect([a.body.outcome, b.body.outcome].sort()).toEqual(['duplicate', 'processed']);
    expect(await retestNotices()).toHaveLength(1);
  });

  test('#4 safety-net poll skips issues whose Jira ticket was deleted', async () => {
    await issueService.markIssueDeletedInJira(issue.id);
    const ids = (await issueModel.findIssuesNeedingSync()).map((i) => i.id);
    expect(ids).not.toContain(issue.id);
  });

  test('#5 safety-net poll re-checks resolved issues until the checklist is signed off', async () => {
    await pool.query(`UPDATE issues SET status = 'resolved' WHERE id = $1`, [issue.id]);
    expect((await issueModel.findIssuesNeedingSync()).map((i) => i.id)).toContain(issue.id);
    await createSignoff({ checklist: chain.checklist, status: 'approved' });
    expect((await issueModel.findIssuesNeedingSync()).map((i) => i.id)).not.toContain(issue.id);
  });

  test('#6 the app trusts one proxy hop so rate limits key on the real client IP', () => {
    expect(app.get('trust proxy')).toBe(1);
  });

  test('#7 a large Jira payload (200 KB) is accepted and processed', async () => {
    const body = payload();
    body.issue.fields.description = 'x'.repeat(200 * 1024);
    const res = await deliver(body);
    expect(res.status).toBe(200);
    expect(res.body.outcome).toBe('processed');
  });
});
