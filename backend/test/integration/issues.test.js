const { mockAuth, bearer } = require('../helpers/auth');
mockAuth();

const jiraComments = [];
jest.mock('../../src/services/jiraService', () => ({
  ...jest.requireActual('../../src/services/jiraService'),
  createJiraIssue: async () => ({ issueKey: `UAT-${Math.floor(Math.random() * 1e6)}` }),
  addJiraComment: async (key, body) => {
    jiraComments.push({ key, body });
  },
}));
jest.mock('../../src/services/geminiService', () => ({
  getModelName: () => 'gemini-test-model',
  generateFreeform: async () => 'summary',
  enhanceIssueDescription: async (t) => `Enhanced: ${t}`,
}));

const request = require('supertest');
const app = require('../../src/app');
const issueService = require('../../src/services/issueService');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { createUser, createProject, createBrdChain, createIssue, createSignoff } = require('../helpers/fixtures');

let pm, pmOther, bu, bo, project, chain;
const as = (user) => ({
  get: (u) => request(app).get(u).set('Authorization', bearer(user)),
  post: (u, b) => request(app).post(u).set('Authorization', bearer(user)).send(b),
  patch: (u, b) => request(app).patch(u).set('Authorization', bearer(user)).send(b),
});
const itemRow = async (id) => (await pool.query('SELECT * FROM checklist_items WHERE id = $1', [id])).rows[0];
const issueRow = async (id) => (await pool.query('SELECT * FROM issues WHERE id = $1', [id])).rows[0];
const retestNotices = async () =>
  (await pool.query(`SELECT * FROM notifications WHERE user_id = $1 AND type = 'retesting_required'`, [bu.id])).rows;

beforeEach(async () => {
  await resetDb();
  jiraComments.length = 0;
  pm = await createUser('pm_ba');
  pmOther = await createUser('pm_ba');
  bu = await createUser('business_user');
  bo = await createUser('business_owner');
  project = await createProject({ pm, members: [bu, bo] });
  chain = await createBrdChain({ project, assignee: bu, itemCount: 1 });
  await pool.query(`UPDATE checklist_items SET status = 'issue_raised' WHERE id = $1`, [chain.items[0].id]);
});

afterAll(closeDb);

describe('A1: resolution only reopens the item when no issues remain open', () => {
  test('Jira resolves one of two open issues → item stays issue_raised, no retest notice', async () => {
    const i1 = await createIssue({ item: chain.items[0], reporter: bu, jiraIssueKey: 'UAT-1' });
    await createIssue({ item: chain.items[0], reporter: bu, jiraIssueKey: 'UAT-2' });
    await issueService.syncIssueStatusFromJira(i1.id, 'Done', 'done');
    expect((await issueRow(i1.id)).status).toBe('resolved');
    expect((await itemRow(chain.items[0].id)).status).toBe('issue_raised');
    expect(await retestNotices()).toHaveLength(0);
  });

  test('resolving the last open issue → item in_progress and exactly one retest notice', async () => {
    const i1 = await createIssue({ item: chain.items[0], reporter: bu, jiraIssueKey: 'UAT-1' });
    await issueService.syncIssueStatusFromJira(i1.id, 'Done', 'done');
    expect((await itemRow(chain.items[0].id)).status).toBe('in_progress');
    expect(await retestNotices()).toHaveLength(1);
  });
});

describe('A2: manual triage', () => {
  test('PM resolves an issue whose Jira sync failed; sign-off can then be generated', async () => {
    const issue = await createIssue({ item: chain.items[0], reporter: bu, jiraSyncStatus: 'failed' });
    const res = await as(pm).patch(`/api/v1/issues/${issue.id}/status`, {
      status: 'resolved',
      resolution_note: 'Fixed in build 42',
    });
    expect(res.status).toBe(200);
    const row = await issueRow(issue.id);
    expect(row).toMatchObject({ status: 'resolved', resolution_note: 'Fixed in build 42' });
    expect((await itemRow(chain.items[0].id)).status).toBe('in_progress');
    expect(jiraComments).toHaveLength(0); // no Jira key → nothing to comment on
  });

  test('manual resolve posts a Jira comment when the issue has a key', async () => {
    const issue = await createIssue({ item: chain.items[0], reporter: bu, jiraIssueKey: 'UAT-7' });
    await as(pm).patch(`/api/v1/issues/${issue.id}/status`, { status: 'closed', resolution_note: "Won't fix" });
    expect(jiraComments).toEqual([{ key: 'UAT-7', body: expect.stringContaining("Won't fix") }]);
  });

  test('note required (400); business owner 403; other PM 404', async () => {
    const issue = await createIssue({ item: chain.items[0], reporter: bu });
    expect((await as(pm).patch(`/api/v1/issues/${issue.id}/status`, { status: 'resolved' })).status).toBe(400);
    expect((await as(bo).patch(`/api/v1/issues/${issue.id}/status`, { status: 'resolved', resolution_note: 'x' })).status).toBe(403);
    expect((await as(pmOther).patch(`/api/v1/issues/${issue.id}/status`, { status: 'resolved', resolution_note: 'x' })).status).toBe(404);
  });
});

describe('scoping', () => {
  test('GET /issues?checklist_item_id=<other project item> → empty (Review Focus #3)', async () => {
    const other = await createBrdChain({ project: await createProject({ pm: pmOther }), itemCount: 1 });
    await createIssue({ item: other.items[0], reporter: pmOther });
    const res = await as(bo).get(`/api/v1/issues?checklist_item_id=${other.items[0].id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.issues).toEqual([]);
  });

  test('GET /issues lists only accessible issues; GET /issues/:id outsider → 404', async () => {
    const mine = await createIssue({ item: chain.items[0], reporter: bu });
    const other = await createBrdChain({ project: await createProject({ pm: pmOther }), itemCount: 1 });
    const theirs = await createIssue({ item: other.items[0], reporter: pmOther });
    const res = await as(pm).get('/api/v1/issues');
    expect(res.body.data.issues.map((i) => i.id)).toEqual([mine.id]);
    expect((await as(pm).get(`/api/v1/issues/${theirs.id}`)).status).toBe(404);
  });

  test('tester reports an issue on an item in another project → 404', async () => {
    const other = await createBrdChain({ project: await createProject({ pm: pmOther }), itemCount: 1 });
    const res = await as(bu).post(`/api/v1/checklist-items/${other.items[0].id}/issues`, { description: 'Page crashes on submit' });
    expect(res.status).toBe(404);
  });
});

test('raising an issue on a checklist with a ready sign-off cancels the sign-off', async () => {
  await pool.query(`UPDATE checklist_items SET status = 'in_progress' WHERE id = $1`, [chain.items[0].id]);
  const s = await createSignoff({ checklist: chain.checklist, status: 'ready' });
  const res = await as(bu).post(`/api/v1/checklist-items/${chain.items[0].id}/issues`, { description: 'Page crashes on submit' });
  expect(res.status).toBe(201);
  expect((await pool.query('SELECT status FROM signoffs WHERE id = $1', [s.id])).rows[0].status).toBe('draft');
});

test('POST /issues/enhance as business_owner → 403', async () => {
  const res = await as(bo).post('/api/v1/issues/enhance', { description: 'it broke' });
  expect(res.status).toBe(403);
});
