const { mockAuth, bearer } = require('../helpers/auth');
mockAuth();

const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../../src/app');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { createUser, createProject, createBrdChain } = require('../helpers/fixtures');

const EVIDENCE_DIR = path.join(__dirname, '../../uploads/evidence');
// Smallest valid PNG (1x1 transparent pixel).
const PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082',
  'hex'
);

let pm, bu, buOther, outsider, project, chain, item;
const upload = (user, itemId, buf = PNG, name = 'proof.png') =>
  request(app)
    .post(`/api/v1/checklist-items/${itemId}/evidence`)
    .set('Authorization', bearer(user))
    .attach('file', buf, name);
const fetchEvidence = (user, itemId) =>
  request(app).get(`/api/v1/checklist-items/${itemId}/evidence`).set('Authorization', bearer(user));
const row = async (id) => (await pool.query('SELECT * FROM checklist_items WHERE id = $1', [id])).rows[0];

beforeEach(async () => {
  await resetDb();
  pm = await createUser('pm_ba');
  bu = await createUser('business_user');
  buOther = await createUser('business_user');
  outsider = await createUser('pm_ba');
  project = await createProject({ pm, members: [bu, buOther] });
  await createProject({ pm: outsider });
  chain = await createBrdChain({ project, assignee: bu, itemCount: 1 });
  item = chain.items[0];
});

// Remove screenshots this suite stored, so test runs don't pile up files.
afterEach(async () => {
  const { rows } = await pool.query('SELECT evidence_path FROM checklist_items WHERE evidence_path IS NOT NULL');
  for (const { evidence_path: name } of rows) fs.rmSync(path.join(EVIDENCE_DIR, name), { force: true });
});

afterAll(closeDb);

test('assigned tester uploads a screenshot; the item records it and the audit log notes it', async () => {
  const res = await upload(bu, item.id);
  expect(res.status).toBe(200);
  expect(res.body.data.hasEvidenceImage).toBe(true);

  const r = await row(item.id);
  expect(r.evidence_path).toMatch(/\.png$/);
  expect(fs.existsSync(path.join(EVIDENCE_DIR, r.evidence_path))).toBe(true);

  const log = await pool.query(`SELECT * FROM audit_logs WHERE action = 'checklist_item.evidence_uploaded'`);
  expect(log.rows).toHaveLength(1);
  expect(log.rows[0].entity_id).toBe(item.id);
});

test('replacing a screenshot removes the old file', async () => {
  await upload(bu, item.id);
  const first = (await row(item.id)).evidence_path;
  await upload(bu, item.id);
  const second = (await row(item.id)).evidence_path;
  expect(second).not.toBe(first);
  expect(fs.existsSync(path.join(EVIDENCE_DIR, first))).toBe(false);
});

test('only images are accepted', async () => {
  const res = await upload(bu, item.id, Buffer.from('hello'), 'notes.txt');
  expect(res.status).toBe(400);
  expect((await row(item.id)).evidence_path).toBeNull();
});

test('a file that claims to be a PNG but is not an image is rejected', async () => {
  const res = await upload(bu, item.id, Buffer.from('not really an image'), 'fake.png');
  expect(res.status).toBe(400);
});

test('a tester cannot attach evidence to a test assigned to someone else', async () => {
  const res = await upload(buOther, item.id);
  expect(res.status).toBe(403);
});

test('project members can view the screenshot; people outside the project cannot', async () => {
  await upload(bu, item.id);
  const ok = await fetchEvidence(pm, item.id);
  expect(ok.status).toBe(200);
  expect(ok.headers['content-type']).toMatch(/^image\/png/);
  expect(Buffer.compare(ok.body, PNG)).toBe(0);

  expect((await fetchEvidence(outsider, item.id)).status).toBe(404);
});

test('viewing evidence on an item without a screenshot is a 404', async () => {
  expect((await fetchEvidence(pm, item.id)).status).toBe(404);
});
