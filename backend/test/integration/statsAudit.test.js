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

  test('BRD filter list only shows accessible BRDs', async () => {
    const res = await get(boA, '/api/v1/audit-logs/filters/brds');
    expect(res.body.data.map((b) => b.id)).toEqual([chainA.brd.id]);
  });
});
