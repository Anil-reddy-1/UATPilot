const { pool, resetDb, closeDb } = require('../helpers/db');
const { createUser, createProject, createBrdChain, createIssue, createSignoff } = require('../helpers/fixtures');
const access = require('../../src/services/projectAccess');

const u = {};
let projA, projB, chainA, chainB, issueA, signoffA, groupA;

beforeAll(async () => {
  await resetDb();
  for (const [k, role] of [
    ['admin', 'admin'], ['pmA', 'pm_ba'], ['pmB', 'pm_ba'],
    ['buA', 'business_user'], ['boA', 'business_owner'], ['buOut', 'business_user'],
  ]) u[k] = await createUser(role);
  projA = await createProject({ pm: u.pmA, members: [u.buA, u.boA] });
  projB = await createProject({ pm: u.pmB });
  chainA = await createBrdChain({ project: projA, assignee: u.buA });
  chainB = await createBrdChain({ project: projB });
  issueA = await createIssue({ item: chainA.items[0], reporter: u.buA });
  signoffA = await createSignoff({ checklist: chainA.checklist });
  groupA = (await pool.query(
    `INSERT INTO checklist_groups (checklist_id, name) VALUES ($1, 'g') RETURNING *`,
    [chainA.checklist.id]
  )).rows[0];
});

afterAll(closeDb);

test.each([
  ['admin', true, true],
  ['pmA', true, true],
  ['pmB', false, false],
  ['buA', true, false],
  ['boA', true, false],
  ['buOut', false, false],
])('%s → access %s, manage %s', async (who, canAccess, canManage) => {
  expect(await access.canAccessProject(u[who], projA.id)).toBe(canAccess);

  const assertAccess = access.assertProjectAccess(u[who], projA.id);
  if (canAccess) await expect(assertAccess).resolves.toBeUndefined();
  else await expect(assertAccess).rejects.toMatchObject({ statusCode: 404 });

  const assertManage = access.assertCanManageProject(u[who], projA.id);
  if (canManage) await expect(assertManage).resolves.toBeUndefined();
  else await expect(assertManage).rejects.toMatchObject({ statusCode: canAccess ? 403 : 404 });
});

test('unknown or malformed project id → 404 even for admin', async () => {
  await expect(access.assertProjectAccess(u.admin, '00000000-0000-0000-0000-000000000000'))
    .rejects.toMatchObject({ statusCode: 404 });
  await expect(access.assertProjectAccess(u.admin, 'not-a-uuid')).rejects.toMatchObject({ statusCode: 404 });
});

test('resolvers walk the FK chain to the project', async () => {
  expect(await access.projectIdForBrd(chainA.brd.id)).toBe(projA.id);
  expect(await access.projectIdForChecklist(chainA.checklist.id)).toBe(projA.id);
  expect(await access.projectIdForItem(chainA.items[0].id)).toBe(projA.id);
  expect(await access.projectIdForGroup(groupA.id)).toBe(projA.id);
  expect(await access.projectIdForIssue(issueA.id)).toBe(projA.id);
  expect(await access.projectIdForSignoff(signoffA.id)).toBe(projA.id);
  expect(await access.projectIdForItem('00000000-0000-0000-0000-000000000000')).toBeNull();
  expect(await access.projectIdForItem('garbage')).toBeNull();
});

test('assertAccessVia resolves, asserts and returns the project id', async () => {
  await expect(access.assertAccessVia('projectIdForItem', chainA.items[0].id, u.buA)).resolves.toBe(projA.id);
  await expect(access.assertAccessVia('projectIdForItem', chainA.items[0].id, u.buOut))
    .rejects.toMatchObject({ statusCode: 404 });
  await expect(access.assertAccessVia('projectIdForItem', chainA.items[0].id, u.buA, { manage: true }))
    .rejects.toMatchObject({ statusCode: 403 });
  await expect(access.assertAccessVia('projectIdForItem', chainB.items[0].id, u.pmA, { manage: true }))
    .rejects.toMatchObject({ statusCode: 404 });
});

test('scopeSql filters list queries by accessible projects', async () => {
  const run = async (user) => {
    const { clause, params } = access.scopeSql(user, 'b', 1);
    const r = await pool.query(`SELECT b.id FROM brds b WHERE ${clause} ORDER BY b.id`, params);
    return r.rows.map((x) => x.id).sort();
  };
  expect(await run(u.buA)).toEqual([chainA.brd.id]);
  expect(await run(u.pmB)).toEqual([chainB.brd.id]);
  expect(await run(u.buOut)).toEqual([]);
  expect(await run(u.admin)).toEqual([chainA.brd.id, chainB.brd.id].sort());
});

test('scopeSql uses the given parameter index', () => {
  const { clause, params } = access.scopeSql(u.buA, 'x', 3);
  expect(clause).toContain('$3');
  expect(clause).toContain('x.project_id');
  expect(params).toEqual([u.buA.id]);
});
