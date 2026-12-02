const { mockAuth, bearer } = require('../helpers/auth');
mockAuth();

const request = require('supertest');
const app = require('../../src/app');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { createUser, createProject, createBrdChain } = require('../helpers/fixtures');

let pm, pmOther, bu, buOut, project, chain, group;
const as = (user) => ({
  get: (u) => request(app).get(u).set('Authorization', bearer(user)),
  post: (u, b) => request(app).post(u).set('Authorization', bearer(user)).send(b),
  patch: (u, b) => request(app).patch(u).set('Authorization', bearer(user)).send(b),
  del: (u) => request(app).delete(u).set('Authorization', bearer(user)),
});

beforeEach(async () => {
  await resetDb();
  pm = await createUser('pm_ba');
  pmOther = await createUser('pm_ba');
  bu = await createUser('business_user');
  buOut = await createUser('business_user');
  project = await createProject({ pm, members: [bu] });
  chain = await createBrdChain({ project, itemCount: 2 });
  group = (await pool.query(
    `INSERT INTO checklist_groups (checklist_id, name) VALUES ($1, 'Login') RETURNING *`,
    [chain.checklist.id]
  )).rows[0];
});

afterAll(closeDb);

test('PM creates a group (routes are mounted)', async () => {
  const res = await as(pm).post(`/api/v1/checklists/${chain.checklist.id}/groups`, { name: 'Payments' });
  expect(res.status).toBe(201);
  const list = await as(pm).get(`/api/v1/checklists/${chain.checklist.id}/groups`);
  expect(list.status).toBe(200);
  expect(list.body.data.map((g) => g.name).sort()).toEqual(['Login', 'Payments']);
});

test('member can read groups; outsider gets 404 on every group route', async () => {
  expect((await as(bu).get(`/api/v1/checklist-groups/${group.id}`)).status).toBe(200);
  const routes = [
    () => as(pmOther).get(`/api/v1/checklists/${chain.checklist.id}/groups`),
    () => as(pmOther).post(`/api/v1/checklists/${chain.checklist.id}/groups`, { name: 'x' }),
    () => as(pmOther).get(`/api/v1/checklist-groups/${group.id}`),
    () => as(pmOther).patch(`/api/v1/checklist-groups/${group.id}`, { name: 'x' }),
    () => as(pmOther).del(`/api/v1/checklist-groups/${group.id}`),
    () => as(pmOther).post(`/api/v1/checklist-groups/${group.id}/assign-user`, { user_id: bu.id }),
    () => as(pmOther).post(`/api/v1/checklist-groups/${group.id}/assign-items`, { item_ids: [chain.items[0].id] }),
    () => as(pmOther).post(`/api/v1/checklist-groups/remove-items`, { item_ids: [chain.items[0].id] }),
    () => as(pmOther).get(`/api/v1/checklist-groups/${group.id}/items`),
    () => as(pmOther).post(`/api/v1/checklist-groups/${group.id}/bulk-assign`, {}),
  ];
  for (const call of routes) expect((await call()).status).toBe(404);
});

test('member cannot mutate groups (403)', async () => {
  expect((await as(bu).patch(`/api/v1/checklist-groups/${group.id}`, { name: 'x' })).status).toBe(403);
});

test('assigning a non-member to a group → 400', async () => {
  const res = await as(pm).post(`/api/v1/checklist-groups/${group.id}/assign-user`, { user_id: buOut.id });
  expect(res.status).toBe(400);
});

test('bulk-assign gives group items to the member and notifies them', async () => {
  await as(pm).post(`/api/v1/checklist-groups/${group.id}/assign-items`, { item_ids: chain.items.map((i) => i.id) });
  expect((await as(pm).post(`/api/v1/checklist-groups/${group.id}/assign-user`, { user_id: bu.id })).status).toBe(200);
  const res = await as(pm).post(`/api/v1/checklist-groups/${group.id}/bulk-assign`, {});
  expect(res.status).toBe(200);
  const rows = await pool.query('SELECT assigned_to FROM checklist_items WHERE checklist_id = $1', [chain.checklist.id]);
  expect(rows.rows.every((r) => r.assigned_to === bu.id)).toBe(true);
  const n = await pool.query('SELECT * FROM notifications WHERE user_id = $1', [bu.id]);
  expect(n.rows.length).toBeGreaterThan(0);
});

test('ungrouping items succeeds and is audited against the group they left', async () => {
  await as(pm).post(`/api/v1/checklist-groups/${group.id}/assign-items`, { item_ids: [chain.items[0].id] });
  const res = await as(pm).post(`/api/v1/checklist-groups/remove-items`, { item_ids: [chain.items[0].id] });
  expect(res.status).toBe(200);
  const logs = await pool.query(`SELECT * FROM audit_logs WHERE action = 'checklist_group.items_removed'`);
  expect(logs.rows).toHaveLength(1);
  expect(logs.rows[0].entity_id).toBe(group.id);
  expect(logs.rows[0].metadata).toMatchObject({ group_name: 'Login', item_count: 1 });
});
