const { mockAuth, bearer } = require('../helpers/auth');
mockAuth();

const request = require('supertest');
const app = require('../../src/app');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { createUser } = require('../helpers/fixtures');

beforeEach(resetDb);
afterAll(closeDb);

test('first-login sync without name stores null (not a shared default), then accepts displayName', async () => {
  const first = await request(app)
    .post('/api/users/sync')
    .set('Authorization', 'Bearer tok-new-user-1')
    .send({});
  expect(first.status).toBe(200);
  expect(first.body.data.displayName).toBeNull();

  const second = await request(app)
    .post('/api/users/sync')
    .set('Authorization', 'Bearer tok-new-user-1')
    .send({ displayName: 'Priya Shah' });
  expect(second.status).toBe(200);
  expect(second.body.data.displayName).toBe('Priya Shah');
});

test('PATCH /api/users/me updates current user name and records audit log', async () => {
  const u = await createUser('business_user', { display_name: 'Old Name' });
  const res = await request(app)
    .patch('/api/users/me')
    .set('Authorization', bearer(u))
    .send({ displayName: '  New Name  ' });
  expect(res.status).toBe(200);
  expect(res.body.data.displayName).toBe('New Name');

  const logs = await pool.query(
    `SELECT action, metadata FROM audit_logs WHERE entity_id = $1 AND action = 'user.profile_updated'`,
    [u.id]
  );
  expect(logs.rows).toHaveLength(1);
});

test('PUT /api/users/:id allows self update by Postgres UUID and blocks other non-admins', async () => {
  const alice = await createUser('business_user', { display_name: 'Alice' });
  const bob = await createUser('business_user', { display_name: 'Bob' });

  const own = await request(app)
    .put(`/api/users/${alice.id}`)
    .set('Authorization', bearer(alice))
    .send({ displayName: 'Alice Updated' });
  expect(own.status).toBe(200);
  expect(own.body.data.displayName).toBe('Alice Updated');

  const other = await request(app)
    .put(`/api/users/${bob.id}`)
    .set('Authorization', bearer(alice))
    .send({ displayName: 'Hacked' });
  expect(other.status).toBe(403);
});

