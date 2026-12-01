const { mockAuth, bearer } = require('../helpers/auth');
mockAuth();

const request = require('supertest');
const app = require('../../src/app');
const redisService = require('../../src/services/redisService');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { createUser, createProject, createBrdChain } = require('../helpers/fixtures');

const api = (user) => ({
  get: (url) => request(app).get(url).set('Authorization', bearer(user)),
  post: (url, body) => request(app).post(url).set('Authorization', bearer(user)).send(body),
  patch: (url, body) => request(app).patch(url).set('Authorization', bearer(user)).send(body),
  del: (url) => request(app).delete(url).set('Authorization', bearer(user)),
});

let admin, pmA, pmB, buA, boA, buOut;

beforeEach(async () => {
  await resetDb();
  admin = await createUser('admin');
  pmA = await createUser('pm_ba');
  pmB = await createUser('pm_ba');
  buA = await createUser('business_user');
  boA = await createUser('business_owner');
  buOut = await createUser('business_user');
});

afterAll(closeDb);

const itemRow = async (id) => (await pool.query('SELECT * FROM checklist_items WHERE id = $1', [id])).rows[0];

describe('create / list / get', () => {
  test('pm_ba creates a project and becomes its PM', async () => {
    const res = await api(pmA).post('/api/v1/projects', { name: 'Acme App', client_name: 'Acme' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ name: 'Acme App', clientName: 'Acme', pmId: pmA.id });
  });

  test('business_user cannot create a project', async () => {
    expect((await api(buA).post('/api/v1/projects', { name: 'X' })).status).toBe(403);
  });

  test('duplicate name (case-insensitive) → 409', async () => {
    await api(pmA).post('/api/v1/projects', { name: 'Acme' });
    expect((await api(pmB).post('/api/v1/projects', { name: 'ACME' })).status).toBe(409);
  });

  test('GET /projects lists only accessible projects, with counts', async () => {
    const pA = await createProject({ pm: pmA, members: [buA] });
    await createProject({ pm: pmB });
    await createBrdChain({ project: pA, assignee: buA });

    const asBu = await api(buA).get('/api/v1/projects');
    expect(asBu.status).toBe(200);
    expect(asBu.body.data.map((p) => p.id)).toEqual([pA.id]);
    expect(asBu.body.data[0]).toMatchObject({ brdCount: 1, openIssueCount: 0, itemCount: 2, completedItemCount: 0 });

    expect((await api(admin).get('/api/v1/projects')).body.data).toHaveLength(2);
    expect((await api(buOut).get('/api/v1/projects')).body.data).toHaveLength(0);
  });

  test('GET /projects/:id groups BRDs by release; outsider → 404', async () => {
    const pA = await createProject({ pm: pmA, members: [boA] });
    await createBrdChain({ project: pA, releaseName: 'R1' });
    await createBrdChain({ project: pA, releaseName: 'R2' });
    await createBrdChain({ project: pA, releaseName: 'R2' });

    const res = await api(boA).get(`/api/v1/projects/${pA.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.brdsByRelease.R1).toHaveLength(1);
    expect(res.body.data.brdsByRelease.R2).toHaveLength(2);
    expect(res.body.data.pm).toMatchObject({ id: pmA.id });

    expect((await api(buOut).get(`/api/v1/projects/${pA.id}`)).status).toBe(404);
    expect((await api(pmB).get(`/api/v1/projects/${pA.id}`)).status).toBe(404);
  });
});

describe('update and PM change', () => {
  test('PM renames project; member cannot (403)', async () => {
    const pA = await createProject({ pm: pmA, members: [buA] });
    expect((await api(pmA).patch(`/api/v1/projects/${pA.id}`, { name: 'Renamed' })).body.data.name).toBe('Renamed');
    expect((await api(buA).patch(`/api/v1/projects/${pA.id}`, { name: 'Nope' })).status).toBe(403);
  });

  test('pm_ba cannot change pm_id (403)', async () => {
    const pA = await createProject({ pm: pmA });
    expect((await api(pmA).patch(`/api/v1/projects/${pA.id}`, { pm_id: pmB.id })).status).toBe(403);
  });

  test('admin changes PM: old PM loses access and is notified', async () => {
    const pA = await createProject({ pm: pmA });
    const res = await api(admin).patch(`/api/v1/projects/${pA.id}`, { pm_id: pmB.id });
    expect(res.status).toBe(200);
    expect(res.body.data.pmId).toBe(pmB.id);
    expect((await api(pmA).get(`/api/v1/projects/${pA.id}`)).status).toBe(404);
    expect((await api(pmB).get(`/api/v1/projects/${pA.id}`)).status).toBe(200);
    const n = await pool.query(`SELECT * FROM notifications WHERE user_id = $1 AND type = 'project_pm_changed'`, [pmA.id]);
    expect(n.rows).toHaveLength(1);
  });

  test('new PM must be a pm_ba user', async () => {
    const pA = await createProject({ pm: pmA });
    expect((await api(admin).patch(`/api/v1/projects/${pA.id}`, { pm_id: buA.id })).status).toBe(400);
  });
});

describe('members', () => {
  test('PM adds testers and owners; list shows them', async () => {
    const pA = await createProject({ pm: pmA });
    const res = await api(pmA).post(`/api/v1/projects/${pA.id}/members`, { userIds: [buA.id, boA.id] });
    expect(res.status).toBe(201);
    const list = await api(pmA).get(`/api/v1/projects/${pA.id}/members`);
    expect(list.body.data.map((m) => m.id).sort()).toEqual([buA.id, boA.id].sort());
    expect((await api(buA).get(`/api/v1/projects/${pA.id}`)).status).toBe(200);
  });

  test('adding a pm_ba or admin as member → 400', async () => {
    const pA = await createProject({ pm: pmA });
    expect((await api(pmA).post(`/api/v1/projects/${pA.id}/members`, { userIds: [pmB.id] })).status).toBe(400);
    expect((await api(pmA).post(`/api/v1/projects/${pA.id}/members`, { userIds: [admin.id] })).status).toBe(400);
  });

  test('member cannot add members (403); outsider PM gets 404', async () => {
    const pA = await createProject({ pm: pmA, members: [buA] });
    expect((await api(buA).post(`/api/v1/projects/${pA.id}/members`, { userIds: [buOut.id] })).status).toBe(403);
    expect((await api(pmB).post(`/api/v1/projects/${pA.id}/members`, { userIds: [buOut.id] })).status).toBe(404);
  });

  test('removing a member unassigns their open items in that project only, drops group membership, notifies PM', async () => {
    const pA = await createProject({ pm: pmA, members: [buA] });
    const pB = await createProject({ pm: pmB, members: [buA] });
    const a = await createBrdChain({ project: pA, assignee: buA, itemCount: 2 });
    const b = await createBrdChain({ project: pB, assignee: buA, itemCount: 1 });
    await pool.query(`UPDATE checklist_items SET status = 'completed', completed_at = now() WHERE id = $1`, [a.items[1].id]);
    const g = (await pool.query(`INSERT INTO checklist_groups (checklist_id, name) VALUES ($1, 'g') RETURNING id`, [a.checklist.id])).rows[0];
    await pool.query(`INSERT INTO checklist_group_users (group_id, user_id) VALUES ($1, $2)`, [g.id, buA.id]);
    redisService.cancelReminder = jest.fn(async () => null);

    const res = await api(pmA).del(`/api/v1/projects/${pA.id}/members/${buA.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.unassignedItemIds).toEqual([a.items[0].id]);

    expect((await itemRow(a.items[0].id)).assigned_to).toBeNull();
    expect((await itemRow(a.items[1].id)).assigned_to).toBe(buA.id); // completed work keeps its tester
    expect((await itemRow(b.items[0].id)).assigned_to).toBe(buA.id); // other project untouched
    expect((await pool.query('SELECT * FROM checklist_group_users WHERE user_id = $1', [buA.id])).rows).toHaveLength(0);
    expect(redisService.cancelReminder).toHaveBeenCalledWith(a.items[0].id);
    const n = await pool.query(`SELECT * FROM notifications WHERE user_id = $1 AND type = 'project_member_removed'`, [pmA.id]);
    expect(n.rows).toHaveLength(1);

    // Review Focus #1: access gone immediately for A, kept for B
    expect((await api(buA).get(`/api/v1/projects/${pA.id}`)).status).toBe(404);
    expect((await api(buA).get(`/api/v1/projects/${pB.id}`)).status).toBe(200);
  });
});

describe('move BRD between projects', () => {
  test('requires manage on both projects', async () => {
    const pA = await createProject({ pm: pmA });
    const pB = await createProject({ pm: pmB });
    const a = await createBrdChain({ project: pA });
    expect((await api(pmA).patch(`/api/v1/brds/${a.brd.id}/project`, { project_id: pB.id })).status).toBe(404);
    expect((await api(admin).patch(`/api/v1/brds/${a.brd.id}/project`, { project_id: pB.id })).status).toBe(200);
  });

  test('unassigns items whose assignee is not a member of the target (Review Focus #2)', async () => {
    const pA = await createProject({ pm: pmA, members: [buA, buOut] });
    const pA2 = await createProject({ pm: pmA, members: [buOut] });
    const a = await createBrdChain({ project: pA, assignee: buA, itemCount: 1 });
    const a2 = await createBrdChain({ project: pA, assignee: buOut, itemCount: 1 });

    const res = await api(pmA).patch(`/api/v1/brds/${a.brd.id}/project`, { project_id: pA2.id });
    expect(res.status).toBe(200);
    expect(res.body.data.unassignedItemIds).toEqual([a.items[0].id]);
    expect((await itemRow(a.items[0].id)).assigned_to).toBeNull();

    const res2 = await api(pmA).patch(`/api/v1/brds/${a2.brd.id}/project`, { project_id: pA2.id });
    expect(res2.body.data.unassignedItemIds).toEqual([]);
    expect((await itemRow(a2.items[0].id)).assigned_to).toBe(buOut.id);
  });
});
