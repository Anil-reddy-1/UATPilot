const { mockAuth, bearer } = require('../helpers/auth');
mockAuth();

const request = require('supertest');
const app = require('../../src/app');
const { resetDb, closeDb } = require('../helpers/db');
const { createUser } = require('../helpers/fixtures');

beforeEach(resetDb);
afterAll(closeDb);

test('authenticated GET /api/users/me returns the db user', async () => {
  const u = await createUser('pm_ba');
  const res = await request(app).get('/api/users/me').set('Authorization', bearer(u));
  expect(res.status).toBe(200);
  expect(res.body.data.id).toBe(u.id);
});

test('missing token → 401', async () => {
  const res = await request(app).get('/api/users/me');
  expect(res.status).toBe(401);
});
