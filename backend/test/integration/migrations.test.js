/**
 * Migrations 017–020: projects, members, brds.project_id backfill, signoff integrity.
 * Rolls the test DB back to 016, seeds legacy data, migrates up, asserts the backfill.
 */
const { execSync } = require('child_process');
const path = require('path');
const { pool, resetDb, closeDb } = require('../helpers/db');

const migrate = (args) =>
  execSync(`node scripts/migrate.js ${args}`, {
    cwd: path.resolve(__dirname, '../..'),
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
    stdio: 'pipe',
  });

async function rollbackTo016() {
  const { rows } = await pool.query(`SELECT count(*)::int AS n FROM pgmigrations WHERE name > '016'`);
  if (rows[0].n > 0) migrate(`down ${rows[0].n}`);
}

const user = async (uid, name, role) =>
  (await pool.query(
    `INSERT INTO users (firebase_uid, email, display_name, role) VALUES ($1, $2, $3, $4) RETURNING *`,
    [uid, `${uid}@t.local`, name, role]
  )).rows[0];

const brd = async (uploader, title) =>
  (await pool.query(
    `INSERT INTO brds (title, original_filename, storage_path, uploaded_by, release_name)
     VALUES ($1, 'f.txt', '/tmp/f', $2, 'R1') RETURNING *`,
    [title, uploader.id]
  )).rows[0];

const checklist = async (b) =>
  (await pool.query(
    `INSERT INTO checklists (brd_id, release_name, generated_by_model) VALUES ($1, 'R1', 'm') RETURNING *`,
    [b.id]
  )).rows[0];

let pm1, pm2, pm3, bo1, bu1, bu2, brdA, brdB, brdC, clA;

beforeAll(async () => {
  await rollbackTo016();
  await resetDb();
  pm1 = await user('pm1', 'PM One', 'pm_ba');
  pm2 = await user('pm2', 'PM Two', 'pm_ba');
  pm3 = await user('pm3', 'PM One', 'pm_ba'); // same display name as pm1
  bo1 = await user('bo1', 'Owner', 'business_owner');
  bu1 = await user('bu1', 'Tester One', 'business_user');
  bu2 = await user('bu2', 'Tester Two', 'business_user');

  brdA = await brd(pm1, 'A');
  brdB = await brd(pm2, 'B');
  brdC = await brd(pm3, 'C');
  clA = await checklist(brdA);
  const clB = await checklist(brdB);
  await pool.query(
    `INSERT INTO checklist_items (checklist_id, description, assigned_to) VALUES ($1, 'x', $2)`,
    [clA.id, bu1.id]
  );
  const g = (await pool.query(
    `INSERT INTO checklist_groups (checklist_id, name) VALUES ($1, 'g') RETURNING id`,
    [clB.id]
  )).rows[0];
  await pool.query(`INSERT INTO checklist_group_users (group_id, user_id) VALUES ($1, $2)`, [g.id, bu2.id]);
  // two open signoffs on one checklist (legacy duplicate) — 020 must dedupe
  for (const status of ['ready', 'draft']) {
    await pool.query(
      `INSERT INTO signoffs (checklist_id, generated_by_model, summary_text, completion_stats, issue_stats, status)
       VALUES ($1, 'm', 's', '{}', '{}', $2)`,
      [clA.id, status]
    );
  }

  migrate('up');
});

afterAll(closeDb);

const projectOf = async (b) =>
  (await pool.query(
    `SELECT p.* FROM projects p JOIN brds b ON b.project_id = p.id WHERE b.id = $1`,
    [b.id]
  )).rows[0];

const membersOf = async (p) =>
  (await pool.query(`SELECT user_id FROM project_members WHERE project_id = $1`, [p.id])).rows.map((r) => r.user_id);

test('one "Unassigned — <uploader>" project per uploader, PM = uploader', async () => {
  const { rows } = await pool.query('SELECT * FROM projects');
  expect(rows).toHaveLength(3);
  const pA = await projectOf(brdA);
  expect(pA).toMatchObject({ pm_id: pm1.id, created_by: pm1.id, name: 'Unassigned — PM One' });
  expect((await projectOf(brdB)).pm_id).toBe(pm2.id);
  const pC = await projectOf(brdC);
  expect(pC.pm_id).toBe(pm3.id);
  expect(pC.name).toBe('Unassigned — PM One (pm3@t.local)');
});

test('members: involved testers + all business owners', async () => {
  const mA = await membersOf(await projectOf(brdA));
  expect(mA).toEqual(expect.arrayContaining([bu1.id, bo1.id]));
  expect(mA).not.toContain(bu2.id);
  const mB = await membersOf(await projectOf(brdB));
  expect(mB).toEqual(expect.arrayContaining([bu2.id, bo1.id]));
  expect(mB).not.toContain(bu1.id);
});

test('brds.project_id is NOT NULL', async () => {
  await expect(
    pool.query(
      `INSERT INTO brds (title, original_filename, storage_path, uploaded_by, release_name, project_id)
       VALUES ('x', 'f', '/tmp', $1, 'R', NULL)`,
      [pm1.id]
    )
  ).rejects.toThrow(/null value/);
});

test('legacy duplicate open signoffs are deduplicated', async () => {
  const { rows } = await pool.query(
    `SELECT status, cancelled_reason FROM signoffs WHERE checklist_id = $1 ORDER BY created_at`,
    [clA.id]
  );
  const open = rows.filter((r) => ['draft', 'ready'].includes(r.status));
  expect(open).toHaveLength(1);
  expect(rows.find((r) => r.cancelled_reason === 'deduplicated by migration 020')).toBeDefined();
});

test('at most one draft/ready signoff per checklist', async () => {
  await expect(
    pool.query(
      `INSERT INTO signoffs (checklist_id, generated_by_model, summary_text, completion_stats, issue_stats, status)
       VALUES ($1, 'm', 's', '{}', '{}', 'ready')`,
      [clA.id]
    )
  ).rejects.toMatchObject({ code: '23505' });
});

test('issues.resolution_note and projects name uniqueness exist', async () => {
  const cols = await pool.query(
    `SELECT column_name FROM information_schema.columns WHERE table_name = 'issues' AND column_name = 'resolution_note'`
  );
  expect(cols.rows).toHaveLength(1);
  await expect(
    pool.query(`INSERT INTO projects (name, pm_id, created_by) VALUES ('unassigned — pm two', $1, $1)`, [pm2.id])
  ).rejects.toMatchObject({ code: '23505' });
});
