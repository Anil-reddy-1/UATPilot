const { mockAuth, bearer } = require('../helpers/auth');
mockAuth();

const request = require('supertest');
const app = require('../../src/app');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { createUser, createProject, createBrdChain, createIssue, createSignoff } = require('../helpers/fixtures');

let admin, pmA, pmB, boA, buA, projA, projB, chainA, chainB;
const get = (user, url) => request(app).get(url).set('Authorization', bearer(user));
const audit = (actorId, action, entityType, entityId) =>
  pool.query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata) VALUES ($1, $2, $3, $4, '{}')`,
    [actorId.id, action, entityType, entityId]
  );

beforeAll(async () => {
  await resetDb();
  admin = await createUser('admin');
  pmA = await createUser('pm_ba');
  pmB = await createUser('pm_ba');
  boA = await createUser('business_owner');
  buA = await createUser('business_user');
  projA = await createProject({ pm: pmA, members: [boA, buA] });
  projB = await createProject({ pm: pmB, members: [buA] });

  chainA = await createBrdChain({ project: projA, assignee: buA, itemCount: 2 });
  chainB = await createBrdChain({ project: projB, assignee: buA, itemCount: 3 });
  await createBrdChain({ project: projB, itemCount: 1 });
  await pool.query(`UPDATE checklist_items SET status = 'completed' WHERE id = $1`, [chainA.items[0].id]);
  await createIssue({ item: chainB.items[0], reporter: buA });
  await createIssue({ item: chainB.items[1], reporter: buA });
  await createSignoff({ checklist: chainB.checklist, status: 'ready' });

  await audit(pmA, 'checklist_item.updated', 'checklist_item', chainA.items[0].id);
  await audit(pmB, 'checklist_item.updated', 'checklist_item', chainB.items[0].id);
  await audit(pmA, 'project.created', 'project', projA.id);
  await audit(admin, 'user.role_changed', 'user', admin.id);
});

afterAll(closeDb);

describe('stats', () => {
  test('pm_ba counts only their projects', async () => {
    expect((await get(pmA, '/api/v1/stats/pm-ba')).body.data.totalBrds).toBe(1);
    expect((await get(pmB, '/api/v1/stats/pm-ba')).body.data.totalBrds).toBe(2);
  });

  test('business_owner counts only member projects', async () => {
    const res = await get(boA, '/api/v1/stats/business-owner');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ activeReleases: 1, openIssues: 0, pendingApprovals: 0, avgCompletion: 50 });
  });

  test('business_user counts items across their projects; ?project_id narrows', async () => {
    expect((await get(buA, '/api/v1/stats/business-user')).body.data.total).toBe(5);
    expect((await get(buA, `/api/v1/stats/business-user?project_id=${projA.id}`)).body.data.total).toBe(2);
  });

  test('?project_id of an inaccessible project → zeros, not 404', async () => {
    const res = await get(pmA, `/api/v1/stats/pm-ba?project_id=${projB.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.totalBrds).toBe(0);
  });
});

describe('audit logs', () => {
  test('business_owner sees only entries resolving to their projects', async () => {
    const res = await get(boA, '/api/v1/audit-logs');
    expect(res.status).toBe(200);
    const ids = res.body.data.map((l) => l.entityId).sort();
    expect(ids).toEqual([chainA.items[0].id, projA.id].sort());
  });

  test('admin sees everything', async () => {
    const res = await get(admin, '/api/v1/audit-logs');
    expect(res.body.data).toHaveLength(4);
  });

  test('entity trail for another project → 404 for business_owner', async () => {
    const res = await get(boA, `/api/v1/audit-logs/entity/checklist_item/${chainB.items[0].id}`);
    expect(res.status).toBe(404);
    const ok = await get(boA, `/api/v1/audit-logs/entity/checklist_item/${chainA.items[0].id}`);
    expect(ok.status).toBe(200);
  });

  test('newest entries come first', async () => {
    const res = await get(admin, '/api/v1/audit-logs');
    const times = res.body.data.map((l) => new Date(l.createdAt).getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(res.body.data[0].action).toBe('user.role_changed');
  });

  test('each entry names what it touched and where', async () => {
    const res = await get(admin, '/api/v1/audit-logs');
    const item = res.body.data.find((l) => l.entityId === chainA.items[0].id);
    expect(item.context).toMatchObject({
      entityLabel: chainA.items[0].description,
      projectName: projA.name,
      brdTitle: chainA.brd.title,
      releaseName: 'R1',
    });
    const proj = res.body.data.find((l) => l.entityId === projA.id);
    expect(proj.context).toMatchObject({ entityLabel: projA.name, projectName: projA.name });
    const usr = res.body.data.find((l) => l.action === 'user.role_changed');
    expect(usr.context.entityLabel).toBe(admin.display_name);
    expect(usr.actor).toMatchObject({ displayName: admin.display_name, role: 'admin' });
  });

  test('user ids inside metadata are resolved to names', async () => {
    await pool.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata) VALUES ($1, 'checklist_item.assigned', 'checklist_item', $2, $3)`,
      [pmA.id, chainA.items[1].id, JSON.stringify({ assigned_to: buA.id, previous_assignee: null })]
    );
    const res = await get(admin, '/api/v1/audit-logs?action=checklist_item.assigned');
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].people[buA.id]).toBe(buA.display_name);
    await pool.query(`DELETE FROM audit_logs WHERE action = 'checklist_item.assigned'`);
  });

  test('q searches across all pages: actor name, project name', async () => {
    const byActor = await get(admin, `/api/v1/audit-logs?q=${encodeURIComponent(pmB.display_name)}&limit=1`);
    expect(byActor.body.data.map((l) => l.entityId)).toEqual([chainB.items[0].id]);
    const byProject = await get(admin, `/api/v1/audit-logs?q=${encodeURIComponent(projA.name)}`);
    expect(byProject.body.data.map((l) => l.entityId).sort()).toEqual([chainA.items[0].id, projA.id].sort());
  });

  test('BRD filter on the log list keeps only that BRD', async () => {
    const res = await get(admin, `/api/v1/audit-logs?brd_id=${chainA.brd.id}`);
    expect(res.body.data.map((l) => l.entityId)).toEqual([chainA.items[0].id]);
  });

  test('BRD filter list only shows accessible BRDs', async () => {
    const res = await get(boA, '/api/v1/audit-logs/filters/brds');
    expect(res.body.data.map((b) => b.id)).toEqual([chainA.brd.id]);
  });
});
