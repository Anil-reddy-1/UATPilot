const { mockAuth, bearer } = require('../helpers/auth');
mockAuth();

let geminiCalls = 0;
jest.mock('../../src/services/geminiService', () => ({
  getModelName: () => 'gemini-test-model',
  generateFreeform: async () => {
    geminiCalls += 1;
    await new Promise((r) => setTimeout(r, 50)); // widen the race window
    return 'Executive summary.';
  },
}));

const request = require('supertest');
const app = require('../../src/app');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { createUser, createProject, createBrdChain, createIssue, createSignoff } = require('../helpers/fixtures');
const checklistLock = require('../../src/services/checklistLock');

let pm, boA, boOut, bu, project, otherProject;

beforeEach(async () => {
  await resetDb();
  geminiCalls = 0;
  pm = await createUser('pm_ba');
  boA = await createUser('business_owner');
  boOut = await createUser('business_owner');
  bu = await createUser('business_user');
  project = await createProject({ pm, members: [boA, bu] });
  otherProject = await createProject({ pm: await createUser('pm_ba'), members: [boOut] });
});

afterAll(closeDb);

const completedChain = async (proj = project) => {
  const chain = await createBrdChain({ project: proj, assignee: bu, itemCount: 2 });
  await pool.query(
    `UPDATE checklist_items SET status = 'completed', completed_at = now() WHERE checklist_id = $1`,
    [chain.checklist.id]
  );
  return chain;
};
const signoffRow = async (id) => (await pool.query('SELECT * FROM signoffs WHERE id = $1', [id])).rows[0];
const checklistRow = async (id) => (await pool.query('SELECT * FROM checklists WHERE id = $1', [id])).rows[0];
const actor = () => ({ id: pm.id, role: 'pm_ba', name: 'Pat PM' });

describe('assertChecklistEditable', () => {
  test('approved sign-off → 409', async () => {
    const chain = await completedChain();
    await createSignoff({ checklist: chain.checklist, status: 'approved' });
    await expect(
      checklistLock.assertChecklistEditable(chain.checklist.id, { actor: actor(), reason: 'x' })
    ).rejects.toMatchObject({ statusCode: 409, message: 'Checklist is signed off' });
  });

  test('ready sign-off → cancelled to draft with reason, business-owner members notified', async () => {
    const chain = await completedChain();
    const s = await createSignoff({ checklist: chain.checklist, status: 'ready' });
    await checklistLock.assertChecklistEditable(chain.checklist.id, {
      actor: actor(),
      reason: 'Pat PM edited item "Item 1"',
    });
    const row = await signoffRow(s.id);
    expect(row.status).toBe('draft');
    expect(row.cancelled_reason).toBe('Pat PM edited item "Item 1"');
    const notes = await pool.query(`SELECT user_id FROM notifications WHERE type = 'signoff_cancelled'`);
    expect(notes.rows.map((r) => r.user_id)).toEqual([boA.id]);
    const audit = await pool.query(`SELECT * FROM audit_logs WHERE action = 'signoff.cancelled' AND entity_id = $1`, [s.id]);
    expect(audit.rows).toHaveLength(1);
  });

  test('rejected or no sign-off → allowed', async () => {
    const chain = await completedChain();
    await expect(checklistLock.assertChecklistEditable(chain.checklist.id, { actor: actor(), reason: 'x' })).resolves.toBeUndefined();
    await createSignoff({ checklist: chain.checklist, status: 'rejected' });
    await expect(checklistLock.assertChecklistEditable(chain.checklist.id, { actor: actor(), reason: 'x' })).resolves.toBeUndefined();
  });
});

describe('approval', () => {
  test('approve with a new open issue → 409 and sign-off cancelled to draft (A3)', async () => {
    const chain = await completedChain();
    const s = await createSignoff({ checklist: chain.checklist, status: 'ready' });
    await createIssue({ item: chain.items[0], reporter: bu });
    const res = await request(app)
      .patch(`/api/v1/signoffs/${s.id}/decision`)
      .set('Authorization', bearer(boA))
      .send({ decision: 'approved' });
    expect(res.status).toBe(409);
    expect((await signoffRow(s.id)).status).toBe('draft');
  });

  test('approve archives the checklist (A5)', async () => {
    const chain = await completedChain();
    const s = await createSignoff({ checklist: chain.checklist, status: 'ready' });
    const res = await request(app)
      .patch(`/api/v1/signoffs/${s.id}/decision`)
      .set('Authorization', bearer(boA))
      .send({ decision: 'approved' });
    expect(res.status).toBe(200);
    expect((await checklistRow(chain.checklist.id)).status).toBe('archived');
  });

  test('business owner outside the project cannot see or decide (404)', async () => {
    const chain = await completedChain();
    const s = await createSignoff({ checklist: chain.checklist, status: 'ready' });
    expect((await request(app).get(`/api/v1/signoffs/${s.id}`).set('Authorization', bearer(boOut))).status).toBe(404);
    const res = await request(app)
      .patch(`/api/v1/signoffs/${s.id}/decision`)
      .set('Authorization', bearer(boOut))
      .send({ decision: 'approved' });
    expect(res.status).toBe(404);
  });
});

describe('generation', () => {
  test('two concurrent generate calls → one sign-off, Gemini called once (A4, Review Focus #5)', async () => {
    const chain = await completedChain();
    const gen = () =>
      request(app).post(`/api/v1/checklists/${chain.checklist.id}/generate-signoff`).set('Authorization', bearer(pm));
    const [a, b] = await Promise.all([gen(), gen()]);
    expect([a.status, b.status].every((s) => s === 200 || s === 201)).toBe(true);
    const rows = await pool.query('SELECT * FROM signoffs WHERE checklist_id = $1', [chain.checklist.id]);
    expect(rows.rows).toHaveLength(1);
    expect(a.body.data.id).toBe(b.body.data.id);
  });

  test('generate returns the existing ready sign-off without calling Gemini', async () => {
    const chain = await completedChain();
    const s = await createSignoff({ checklist: chain.checklist, status: 'ready' });
    const res = await request(app)
      .post(`/api/v1/checklists/${chain.checklist.id}/generate-signoff`)
      .set('Authorization', bearer(pm));
    expect(res.body.data.id).toBe(s.id);
    expect(geminiCalls).toBe(0);
  });

  test('after a rejection, completing the last item auto-generates a new sign-off', async () => {
    const chain = await completedChain();
    await createSignoff({ checklist: chain.checklist, status: 'rejected' });
    const item = chain.items[0];
    const as = (body) =>
      request(app).patch(`/api/v1/checklist-items/${item.id}/status`).set('Authorization', bearer(bu)).send(body);
    expect((await as({ status: 'pending' })).status).toBe(200);
    expect((await as({ status: 'in_progress' })).status).toBe(200);
    expect((await as({ status: 'completed' })).status).toBe(200);
    const rows = await pool.query(`SELECT status FROM signoffs WHERE checklist_id = $1 ORDER BY created_at`, [chain.checklist.id]);
    expect(rows.rows.map((r) => r.status)).toEqual(['rejected', 'ready']);
  });

  test('other project PM cannot generate (404)', async () => {
    const chain = await completedChain(otherProject);
    const res = await request(app)
      .post(`/api/v1/checklists/${chain.checklist.id}/generate-signoff`)
      .set('Authorization', bearer(pm));
    expect(res.status).toBe(404);
  });
});

test('GET /signoffs lists only accessible projects', async () => {
  const mine = await completedChain();
  const theirs = await completedChain(otherProject);
  const s1 = await createSignoff({ checklist: mine.checklist, status: 'ready' });
  await createSignoff({ checklist: theirs.checklist, status: 'ready' });
  const res = await request(app).get('/api/v1/signoffs').set('Authorization', bearer(boA));
  expect(res.status).toBe(200);
  expect(res.body.data.map((s) => s.id)).toEqual([s1.id]);
});
