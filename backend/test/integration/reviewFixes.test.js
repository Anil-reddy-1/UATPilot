/**
 * Regression tests for the final whole-branch review findings (Important 1–6).
 */
const { mockAuth, bearer } = require('../helpers/auth');
mockAuth();
jest.mock('../../src/services/geminiService', () => ({
  getModelName: () => 'gemini-test-model',
  generateFreeform: async () => 'Executive summary.',
}));

const listenersBefore = process.listenerCount('SIGTERM');
const request = require('supertest');
const app = require('../../src/app');
const redisService = require('../../src/services/redisService');
const itemUpdateNotifier = require('../../src/services/itemUpdateNotifier');
const checklistLock = require('../../src/services/checklistLock');
const signoffModel = require('../../src/models/signoffModel');
const signoffService = require('../../src/services/signoffService');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { createUser, createProject, createBrdChain, createSignoff } = require('../helpers/fixtures');

let pm, bu, bo, project, other, chain;
const as = (user) => ({
  get: (u) => request(app).get(u).set('Authorization', bearer(user)),
  post: (u, b) => request(app).post(u).set('Authorization', bearer(user)).send(b),
  patch: (u, b) => request(app).patch(u).set('Authorization', bearer(user)).send(b),
  del: (u) => request(app).delete(u).set('Authorization', bearer(user)),
});
const signoffStatus = async (id) => (await pool.query('SELECT status FROM signoffs WHERE id = $1', [id])).rows[0].status;

beforeEach(async () => {
  await resetDb();
  redisService.__resetPending();
  pm = await createUser('pm_ba');
  bu = await createUser('business_user');
  bo = await createUser('business_owner');
  project = await createProject({ pm, members: [bu, bo] });
  other = await createProject({ pm: await createUser('pm_ba'), members: [bu] });
  chain = await createBrdChain({ project, assignee: bu, itemCount: 2 });
});

afterAll(closeDb);

test('#1 removed tester no longer sees the project\'s completed items in /my-items', async () => {
  await pool.query(`UPDATE checklist_items SET status = 'completed', completed_at = now() WHERE id = $1`, [chain.items[1].id]);
  const keep = await createBrdChain({ project: other, assignee: bu, itemCount: 1 });
  expect((await as(pm).del(`/api/v1/projects/${project.id}/members/${bu.id}`)).status).toBe(200);

  const res = await as(bu).get('/api/v1/my-items');
  expect(res.status).toBe(200);
  expect(res.body.data.map((i) => i.id)).toEqual([keep.items[0].id]);
});

test('#2 generating a sign-off on an approved checklist → 409', async () => {
  await pool.query(`UPDATE checklist_items SET status = 'completed', completed_at = now() WHERE checklist_id = $1`, [chain.checklist.id]);
  await createSignoff({ checklist: chain.checklist, status: 'approved' });
  const res = await as(pm).post(`/api/v1/checklists/${chain.checklist.id}/generate-signoff`);
  expect(res.status).toBe(409);
  const rows = await pool.query('SELECT status FROM signoffs WHERE checklist_id = $1', [chain.checklist.id]);
  expect(rows.rows.map((r) => r.status)).toEqual(['approved']);
});

test('#3 saving an item without changes keeps a ready sign-off ready', async () => {
  const s = await createSignoff({ checklist: chain.checklist, status: 'ready' });
  const res = await as(pm).patch(`/api/v1/checklist-items/${chain.items[0].id}`, {
    description: 'Item 1',
    sourceAcReference: 'AC-1',
    dueAt: null,
    groupId: null,
  });
  expect(res.status).toBe(200);
  expect(await signoffStatus(s.id)).toBe('ready');
});

test('#4 no batched email for a tester who was removed before the window closed', async () => {
  await as(pm).patch(`/api/v1/checklist-items/${chain.items[0].id}`, { description: 'Changed' });
  await as(pm).del(`/api/v1/projects/${project.id}/members/${bu.id}`);
  expect(await itemUpdateNotifier.flushDue(Date.now() + 10 * 60 * 1000)).toBe(0);
  const emails = await pool.query(
    `SELECT * FROM notifications WHERE user_id = $1 AND type = 'checklist_item_updated' AND delivery_status <> 'in_app_only'`,
    [bu.id]
  );
  expect(emails.rows).toHaveLength(0);
});

describe('#5 sign-off status races', () => {
  test('edit loses the race to an approval → 409 instead of editing a signed-off checklist', async () => {
    const s = await createSignoff({ checklist: chain.checklist, status: 'approved' });
    // The lock read saw "ready" just before the approval committed
    const realQuery = pool.query.bind(pool);
    const spy = jest.spyOn(pool, 'query').mockImplementationOnce(async () => ({ rows: [{ id: s.id, status: 'ready' }] }));
    await expect(
      checklistLock.assertChecklistEditable(chain.checklist.id, { actor: { id: pm.id }, reason: 'x' })
    ).rejects.toMatchObject({ statusCode: 409 });
    spy.mockRestore();
    expect(realQuery).toBeDefined();
  });

  test('approval loses the race to a cancellation → 409, sign-off stays draft', async () => {
    await pool.query(`UPDATE checklist_items SET status = 'completed', completed_at = now() WHERE checklist_id = $1`, [chain.checklist.id]);
    const s = await createSignoff({ checklist: chain.checklist, status: 'draft' });
    const real = signoffModel.findSignoffById;
    // The decision read saw "ready" just before the cancellation committed
    const spy = jest.spyOn(signoffModel, 'findSignoffById').mockImplementationOnce(async (id) => ({ ...(await real(id)), status: 'ready' }));
    await expect(
      signoffService.approveOrRejectSignoff(s.id, { decision: 'approved' }, bo.id, 'business_owner')
    ).rejects.toMatchObject({ statusCode: 409 });
    spy.mockRestore();
    expect(await signoffStatus(s.id)).toBe('draft');
  });
});

test('#6 importing the app registers no process signal handlers', () => {
  expect(process.listenerCount('SIGTERM')).toBe(listenersBefore);
});
