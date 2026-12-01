const { mockAuth, bearer } = require('../helpers/auth');
mockAuth();

const request = require('supertest');
const app = require('../../src/app');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { createUser, createProject, createBrdChain, createSignoff } = require('../helpers/fixtures');
const checklistService = require('../../src/services/checklistService');

let pm, pmOther, bu, buNonMember, bo, project, chain;
const as = (user) => ({
  get: (u) => request(app).get(u).set('Authorization', bearer(user)),
  post: (u, b) => request(app).post(u).set('Authorization', bearer(user)).send(b),
  patch: (u, b) => request(app).patch(u).set('Authorization', bearer(user)).send(b),
  del: (u) => request(app).delete(u).set('Authorization', bearer(user)),
});
const itemRow = async (id) => (await pool.query('SELECT * FROM checklist_items WHERE id = $1', [id])).rows[0];

beforeEach(async () => {
  await resetDb();
  pm = await createUser('pm_ba');
  pmOther = await createUser('pm_ba');
  bu = await createUser('business_user');
  buNonMember = await createUser('business_user');
  bo = await createUser('business_owner');
  project = await createProject({ pm, members: [bu, bo] });
  await createProject({ pm: pmOther, members: [buNonMember] });
  chain = await createBrdChain({ project, assignee: bu, itemCount: 2 });
});

afterAll(closeDb);

describe('edit permissions (security fix)', () => {
  test('business_user PATCH /checklist-items/:id → 403', async () => {
    const res = await as(bu).patch(`/api/v1/checklist-items/${chain.items[0].id}`, { description: 'hacked' });
    expect(res.status).toBe(403);
    expect((await itemRow(chain.items[0].id)).description).toBe('Item 1');
  });

  test('PM PATCH with status or assignedTo → 400 (not allowed on this route)', async () => {
    expect((await as(pm).patch(`/api/v1/checklist-items/${chain.items[0].id}`, { status: 'completed' })).status).toBe(400);
    expect((await as(pm).patch(`/api/v1/checklist-items/${chain.items[0].id}`, { assignedTo: buNonMember.id })).status).toBe(400);
  });

  test('PM edits description; other PM → 404', async () => {
    const ok = await as(pm).patch(`/api/v1/checklist-items/${chain.items[0].id}`, { description: 'Updated text' });
    expect(ok.status).toBe(200);
    expect((await itemRow(chain.items[0].id)).description).toBe('Updated text');
    expect((await as(pmOther).patch(`/api/v1/checklist-items/${chain.items[0].id}`, { description: 'x' })).status).toBe(404);
  });

  test('edit on a signed-off (approved) checklist → 409', async () => {
    await createSignoff({ checklist: chain.checklist, status: 'approved' });
    const res = await as(pm).patch(`/api/v1/checklist-items/${chain.items[0].id}`, { description: 'late' });
    expect(res.status).toBe(409);
  });
});

describe('add item', () => {
  test('PM adds an item with a group and a member assignee → 201', async () => {
    const g = (await pool.query(`INSERT INTO checklist_groups (checklist_id, name) VALUES ($1, 'Login') RETURNING id`, [chain.checklist.id])).rows[0];
    const res = await as(pm).post(`/api/v1/checklists/${chain.checklist.id}/items`, {
      description: 'Verify logout',
      sourceAcReference: 'AC-9',
      groupId: g.id,
      assignedTo: bu.id,
      dueAt: '2027-01-15T10:00:00.000Z',
    });
    expect(res.status).toBe(201);
    const row = await itemRow(res.body.data.id);
    expect(row).toMatchObject({ description: 'Verify logout', group_id: g.id, assigned_to: bu.id, status: 'pending' });
    const n = await pool.query(`SELECT * FROM notifications WHERE user_id = $1`, [bu.id]);
    expect(n.rows.length).toBeGreaterThan(0); // assignment notification
  });

  test('non-member assignee → 400; group from another checklist → 400', async () => {
    expect((await as(pm).post(`/api/v1/checklists/${chain.checklist.id}/items`, { description: 'x', assignedTo: buNonMember.id })).status).toBe(400);
    const other = await createBrdChain({ project });
    const g = (await pool.query(`INSERT INTO checklist_groups (checklist_id, name) VALUES ($1, 'G') RETURNING id`, [other.checklist.id])).rows[0];
    expect((await as(pm).post(`/api/v1/checklists/${chain.checklist.id}/items`, { description: 'x', groupId: g.id })).status).toBe(400);
  });

  test('missing description → 400; tester → 403; other PM → 404', async () => {
    expect((await as(pm).post(`/api/v1/checklists/${chain.checklist.id}/items`, {})).status).toBe(400);
    expect((await as(bu).post(`/api/v1/checklists/${chain.checklist.id}/items`, { description: 'x' })).status).toBe(403);
    expect((await as(pmOther).post(`/api/v1/checklists/${chain.checklist.id}/items`, { description: 'x' })).status).toBe(404);
  });

  test('adding to a checklist with a ready sign-off cancels the sign-off', async () => {
    const s = await createSignoff({ checklist: chain.checklist, status: 'ready' });
    expect((await as(pm).post(`/api/v1/checklists/${chain.checklist.id}/items`, { description: 'x' })).status).toBe(201);
    expect((await pool.query('SELECT status FROM signoffs WHERE id = $1', [s.id])).rows[0].status).toBe('draft');
  });
});

describe('assign', () => {
  test('non-member → 400', async () => {
    const res = await as(pm).patch(`/api/v1/checklist-items/${chain.items[0].id}/assign`, { assigned_to: buNonMember.id });
    expect(res.status).toBe(400);
  });

  test('draft checklist → 409', async () => {
    const draft = await createBrdChain({ project, checklistStatus: 'draft' });
    const res = await as(pm).patch(`/api/v1/checklist-items/${draft.items[0].id}/assign`, { assigned_to: bu.id });
    expect(res.status).toBe(409);
  });
});

describe('checklist status', () => {
  test('only draft/active accepted; active → draft rejected', async () => {
    expect((await as(pm).patch(`/api/v1/checklists/${chain.checklist.id}`, { status: 'completed' })).status).toBe(400);
    expect((await as(pm).patch(`/api/v1/checklists/${chain.checklist.id}`, { status: 'draft' })).status).toBe(400);
  });
});

describe('scoping', () => {
  test('outsiders get 404 on checklist, progress, delete', async () => {
    const id = chain.checklist.id;
    expect((await as(pmOther).get(`/api/v1/checklists/${id}`)).status).toBe(404);
    expect((await as(pmOther).get(`/api/v1/checklists/${id}/progress`)).status).toBe(404);
    expect((await as(pmOther).del(`/api/v1/checklist-items/${chain.items[0].id}`)).status).toBe(404);
  });

  test('GET /checklists returns only accessible checklists', async () => {
    await createBrdChain({ project: (await createProject({ pm: pmOther })) });
    const res = await as(bo).get('/api/v1/checklists');
    expect(res.status).toBe(200);
    expect(res.body.data.map((c) => c.id)).toEqual([chain.checklist.id]);
  });

  test('/my-items hides items of draft checklists', async () => {
    await createBrdChain({ project, assignee: bu, checklistStatus: 'draft' });
    const res = await as(bu).get('/api/v1/my-items');
    expect(res.body.data.map((i) => i.id).sort()).toEqual(chain.items.map((i) => i.id).sort());
    expect(res.body.data[0].project).toEqual({ id: project.id, name: project.name });
  });

  test('tester status update outside their project → 404', async () => {
    const theirs = await createBrdChain({ project: await createProject({ pm: pmOther }), assignee: buNonMember });
    const res = await as(bu).patch(`/api/v1/checklist-items/${theirs.items[0].id}/status`, { status: 'in_progress' });
    expect(res.status).toBe(404);
  });
});

test('updateChecklistItem returns a changed map with from/to for real changes only', async () => {
  const user = { id: pm.id, role: 'pm_ba', name: 'PM' };
  const { item, changed } = await checklistService.updateChecklistItem(
    chain.items[0].id,
    { description: 'New', sourceAcReference: 'AC-1' },
    user
  );
  expect(item.description).toBe('New');
  expect(changed).toEqual({ description: { from: 'Item 1', to: 'New' } });
});

test('GET /checklists/:id includes the project id and each item group', async () => {
  const g = (await pool.query(`INSERT INTO checklist_groups (checklist_id, name) VALUES ($1, 'G') RETURNING id`, [chain.checklist.id])).rows[0];
  await pool.query('UPDATE checklist_items SET group_id = $1 WHERE id = $2', [g.id, chain.items[0].id]);
  const res = await as(pm).get(`/api/v1/checklists/${chain.checklist.id}`);
  expect(res.status).toBe(200);
  expect(res.body.data.projectId).toBe(project.id);
  expect(res.body.data.items.find((i) => i.id === chain.items[0].id).groupId).toBe(g.id);
});
