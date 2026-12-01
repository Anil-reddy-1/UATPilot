const { mockAuth, bearer } = require('../helpers/auth');
mockAuth();
jest.mock('../../src/services/geminiService', () => ({
  generateChecklist: async () => ({ items: [{ description: 'Check login', source_reference: 'AC-1' }] }),
  getModelName: () => 'gemini-test-model',
  generateFreeform: async () => 'summary',
}));

const request = require('supertest');
const app = require('../../src/app');
const { resetDb, closeDb } = require('../helpers/db');
const { createUser, createProject, createBrdChain } = require('../helpers/fixtures');

let admin, pmA, pmB, boA, buOut, projA, projB, chainA, chainB;

beforeEach(async () => {
  await resetDb();
  admin = await createUser('admin');
  pmA = await createUser('pm_ba');
  pmB = await createUser('pm_ba');
  boA = await createUser('business_owner');
  buOut = await createUser('business_owner');
  projA = await createProject({ pm: pmA, members: [boA] });
  projB = await createProject({ pm: pmB });
  chainA = await createBrdChain({ project: projA });
  chainB = await createBrdChain({ project: projB });
});

afterAll(closeDb);

const upload = (user, fields) => {
  let req = request(app).post('/api/v1/brds').set('Authorization', bearer(user));
  for (const [k, v] of Object.entries(fields)) req = req.field(k, v);
  return req.attach('file', Buffer.from('Users can log in.'), 'brd.txt');
};

describe('upload', () => {
  test('requires project_id', async () => {
    const res = await upload(pmA, { title: 'T', release_name: 'R1' });
    expect(res.status).toBe(400);
  });

  test('PM uploads into own project; BRD carries project_id', async () => {
    const res = await upload(pmA, { title: 'T', release_name: 'R1', project_id: projA.id });
    expect(res.status).toBe(201);
    expect(res.body.data.projectId).toBe(projA.id);
  });

  test("into another PM's project → 404", async () => {
    const res = await upload(pmA, { title: 'T', release_name: 'R1', project_id: projB.id });
    expect(res.status).toBe(404);
  });
});

describe('list', () => {
  test('returns only accessible BRDs', async () => {
    const res = await request(app).get('/api/v1/brds').set('Authorization', bearer(boA));
    expect(res.status).toBe(200);
    expect(res.body.data.map((b) => b.id)).toEqual([chainA.brd.id]);
    expect(res.body.data[0]).toMatchObject({ projectId: projA.id, projectName: projA.name, checklistId: chainA.checklist.id });
    const all = await request(app).get('/api/v1/brds').set('Authorization', bearer(admin));
    expect(all.body.data).toHaveLength(2);
  });

  test('?project_id=<other project> → empty list, not data (Review Focus #3)', async () => {
    const res = await request(app).get(`/api/v1/brds?project_id=${projB.id}`).set('Authorization', bearer(pmA));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  test('?project_id filters within accessible projects', async () => {
    const res = await request(app).get(`/api/v1/brds?project_id=${projB.id}`).set('Authorization', bearer(admin));
    expect(res.body.data.map((b) => b.id)).toEqual([chainB.brd.id]);
  });
});

describe('single BRD', () => {
  test('outsider GET → 404', async () => {
    const res = await request(app).get(`/api/v1/brds/${chainA.brd.id}`).set('Authorization', bearer(buOut));
    expect(res.status).toBe(404);
  });

  test('member business_owner can GET', async () => {
    const res = await request(app).get(`/api/v1/brds/${chainA.brd.id}`).set('Authorization', bearer(boA));
    expect(res.status).toBe(200);
  });

  test("other PM cannot DELETE or generate checklist (404)", async () => {
    expect((await request(app).delete(`/api/v1/brds/${chainA.brd.id}`).set('Authorization', bearer(pmB))).status).toBe(404);
    expect(
      (await request(app).post(`/api/v1/brds/${chainA.brd.id}/generate-checklist`).set('Authorization', bearer(pmB))).status
    ).toBe(404);
  });

  test('own PM can DELETE', async () => {
    expect((await request(app).delete(`/api/v1/brds/${chainA.brd.id}`).set('Authorization', bearer(pmA))).status).toBe(200);
  });
});
