const { mockAuth, bearer } = require('../helpers/auth');
mockAuth();
jest.mock('../../src/services/jiraService', () => ({
  ...jest.requireActual('../../src/services/jiraService'),
  createJiraIssue: async () => ({ issueKey: `UAT-${Math.floor(Math.random() * 1e6)}` }),
}));
jest.mock('../../src/services/geminiService', () => ({
  getModelName: () => 'gemini-test-model',
  generateFreeform: async () => 'summary',
}));

const request = require('supertest');
const app = require('../../src/app');
const redisService = require('../../src/services/redisService');
const itemUpdateNotifier = require('../../src/services/itemUpdateNotifier');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { createUser, createProject, createBrdChain } = require('../helpers/fixtures');

let admin, pm, otherPm, bu, bo, boOther, project, chain;
const as = (user) => ({
  post: (u, b) => request(app).post(u).set('Authorization', bearer(user)).send(b),
  patch: (u, b) => request(app).patch(u).set('Authorization', bearer(user)).send(b),
});
const notesOf = async (user, type) =>
  (await pool.query('SELECT * FROM notifications WHERE user_id = $1 AND type = $2 ORDER BY created_at', [user.id, type])).rows;
const emailsOf = async (user, type) =>
  (await pool.query(
    `SELECT * FROM notifications WHERE user_id = $1 AND type = $2 AND delivery_status <> 'in_app_only'`,
    [user.id, type]
  )).rows;
const later = () => Date.now() + 10 * 60 * 1000;

beforeEach(async () => {
  await resetDb();
  redisService.__resetPending();
  admin = await createUser('admin');
  otherPm = await createUser('pm_ba'); // created first: the old "earliest pm_ba" fallback would pick them
  pm = await createUser('pm_ba');
  bu = await createUser('business_user');
  bo = await createUser('business_owner');
  boOther = await createUser('business_owner');
  project = await createProject({ pm, members: [bu, bo] });
  chain = await createBrdChain({ project, assignee: bu, itemCount: 1 });
});

afterAll(closeDb);

describe('recipients', () => {
  test('issue reported → project PM only (not another pm_ba)', async () => {
    const res = await as(bu).post(`/api/v1/checklist-items/${chain.items[0].id}/issues`, {
      description: 'Submit button does nothing',
    });
    expect(res.status).toBe(201);
    expect(await notesOf(pm, 'issue_reported')).toHaveLength(1);
    expect(await notesOf(otherPm, 'issue_reported')).toHaveLength(0);
  });

  test('project PM without an email → admins get the issue email', async () => {
    await pool.query(`UPDATE users SET email = '' WHERE id = $1`, [pm.id]);
    await as(bu).post(`/api/v1/checklist-items/${chain.items[0].id}/issues`, { description: 'Submit button does nothing' });
    expect(await notesOf(admin, 'issue_reported')).toHaveLength(1);
    expect(await notesOf(otherPm, 'issue_reported')).toHaveLength(0);
  });

  test('sign-off ready → business owners who are members only', async () => {
    await pool.query(`UPDATE checklist_items SET status = 'completed', completed_at = now() WHERE id = $1`, [chain.items[0].id]);
    const res = await as(pm).post(`/api/v1/checklists/${chain.checklist.id}/generate-signoff`);
    expect([200, 201]).toContain(res.status);
    expect(await notesOf(bo, 'signoff_ready')).toHaveLength(1);
    expect(await notesOf(boOther, 'signoff_ready')).toHaveLength(0);
  });
});

describe('item updated', () => {
  const edit = (body) => as(pm).patch(`/api/v1/checklist-items/${chain.items[0].id}`, body);

  test('edit of a completed assigned item → in-app notice now, item back to pending, one email after the window', async () => {
    await pool.query(`UPDATE checklist_items SET status = 'completed', completed_at = now() WHERE id = $1`, [chain.items[0].id]);
    expect((await edit({ description: 'Log in with SSO' })).status).toBe(200);

    expect(await notesOf(bu, 'checklist_item_updated')).toHaveLength(1);
    const item = (await pool.query('SELECT status, completed_at FROM checklist_items WHERE id = $1', [chain.items[0].id])).rows[0];
    expect(item).toMatchObject({ status: 'pending', completed_at: null });
    expect(await emailsOf(bu, 'checklist_item_updated')).toHaveLength(0);

    expect(await itemUpdateNotifier.flushDue(later())).toBe(1);
    const emails = await emailsOf(bu, 'checklist_item_updated');
    expect(emails).toHaveLength(1);
    expect(emails[0].template_params.revertedToPending).toBe(true);
  });

  test('three edits within the window → one email with first "from" and last "to"', async () => {
    await edit({ description: 'v2' });
    await edit({ description: 'v3' });
    await edit({ description: 'v4', sourceAcReference: 'AC-99' });
    expect(await itemUpdateNotifier.flushDue(later())).toBe(1);
    const [email] = await emailsOf(bu, 'checklist_item_updated');
    expect(email.template_params.changes).toEqual([
      { field: 'Description', from: 'Item 1', to: 'v4' },
      { field: 'BRD reference', from: 'AC-1', to: 'AC-99' },
    ]);
  });

  test('edit then revert within the window → no email (Review Focus #4)', async () => {
    await edit({ description: 'temporary' });
    await edit({ description: 'Item 1' });
    expect(await itemUpdateNotifier.flushDue(later())).toBe(0);
    expect(await emailsOf(bu, 'checklist_item_updated')).toHaveLength(0);
  });

  test('group-only change and unassigned items → no notification', async () => {
    const g = (await pool.query(`INSERT INTO checklist_groups (checklist_id, name) VALUES ($1, 'G') RETURNING id`, [chain.checklist.id])).rows[0];
    await edit({ groupId: g.id });
    const unassigned = await createBrdChain({ project, itemCount: 1 });
    await as(pm).patch(`/api/v1/checklist-items/${unassigned.items[0].id}`, { description: 'changed' });
    expect(await notesOf(bu, 'checklist_item_updated')).toHaveLength(0);
    expect(await itemUpdateNotifier.flushDue(later())).toBe(0);
  });
});
