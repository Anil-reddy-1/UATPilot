/**
 * End-to-end UAT workflow inside a project:
 * upload → generate checklist → assign → activate → tester completes → sign-off → approve.
 * (Replaces the stale brdWorkflow test.)
 */
const { mockAuth, bearer } = require('../helpers/auth');
mockAuth();
jest.mock('../../src/services/geminiService', () => ({
  generateChecklist: async () => ({
    items: [
      { description: 'Log in with valid credentials', source_reference: 'AC-1' },
      { description: 'Reset password', source_reference: 'AC-2' },
    ],
  }),
  getModelName: () => 'gemini-test-model',
  generateFreeform: async () => 'All items passed.',
}));

const request = require('supertest');
const app = require('../../src/app');
const { resetDb, closeDb } = require('../helpers/db');
const { createUser, createProject } = require('../helpers/fixtures');

let pm, bo, bu, project;
const as = (user) => ({
  get: (u) => request(app).get(u).set('Authorization', bearer(user)),
  post: (u, b) => request(app).post(u).set('Authorization', bearer(user)).send(b),
  patch: (u, b) => request(app).patch(u).set('Authorization', bearer(user)).send(b),
});

beforeAll(async () => {
  await resetDb();
  pm = await createUser('pm_ba');
  bo = await createUser('business_owner');
  bu = await createUser('business_user');
  project = await createProject({ pm, members: [bo, bu] });
});

afterAll(closeDb);

test('full workflow ends with an approved sign-off', async () => {
  const upload = await request(app)
    .post('/api/v1/brds')
    .set('Authorization', bearer(pm))
    .field('title', 'Auth release')
    .field('release_name', 'R1')
    .field('project_id', project.id)
    .attach('file', Buffer.from('Users can log in and reset passwords.'), 'brd.txt');
  expect(upload.status).toBe(201);
  const brdId = upload.body.data.id;

  const gen = await as(pm).post(`/api/v1/brds/${brdId}/generate-checklist`);
  expect(gen.status).toBe(201);
  const checklistId = gen.body.data.checklist.id;
  const itemIds = gen.body.data.items.map((i) => i.id);
  expect(itemIds).toHaveLength(2);

  expect((await as(pm).patch(`/api/v1/checklists/${checklistId}`, { status: 'active' })).status).toBe(200);
  for (const id of itemIds) {
    expect((await as(pm).patch(`/api/v1/checklist-items/${id}/assign`, { assigned_to: bu.id })).status).toBe(200);
  }

  const mine = await as(bu).get('/api/v1/my-items');
  expect(mine.status).toBe(200);
  expect(mine.body.data.map((i) => i.id).sort()).toEqual([...itemIds].sort());

  for (const id of itemIds) {
    expect((await as(bu).patch(`/api/v1/checklist-items/${id}/status`, { status: 'in_progress' })).status).toBe(200);
    expect((await as(bu).patch(`/api/v1/checklist-items/${id}/status`, { status: 'completed' })).status).toBe(200);
  }

  // Completing the last item auto-generates the sign-off
  const list = await as(bo).get('/api/v1/signoffs');
  expect(list.status).toBe(200);
  const signoff = list.body.data.find((s) => s.checklistId === checklistId);
  expect(signoff).toMatchObject({ status: 'ready' });

  const decision = await as(bo).patch(`/api/v1/signoffs/${signoff.id}/decision`, { decision: 'approved' });
  expect(decision.status).toBe(200);
  expect(decision.body.data.status).toBe('approved');
});
