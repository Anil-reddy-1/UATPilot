const { mockAuth, bearer } = require('../helpers/auth');
mockAuth();
// mockAuth stubs the whole email service; this suite needs the real one
// (with Brevo faked below) to check reply-to, escaping and failure handling.
jest.dontMock('../../src/services/emailService');

// Never call Brevo from tests: a fake records what would be sent.
jest.mock('../../src/config/brevo', () => ({
  isBrevoConfigured: () => true,
  getSender: () => ({ email: 'noreply@example.com', name: 'UatPilot' }),
  sendTransactionalEmail: jest.fn(),
  checkConnection: async () => ({ ok: true, message: null, statusCode: 400 }),
}));
const brevo = require('../../src/config/brevo');
// Payloads of successful sends, in order.
const sentPayloads = () =>
  brevo.sendTransactionalEmail.mock.calls
    .filter((_, i) => brevo.sendTransactionalEmail.mock.results[i].type === 'return')
    .map(([payload]) => payload)
    .filter((p, i, all) => all.indexOf(p) === i && !p.__failed);
let failNext = false;

const request = require('supertest');
const app = require('../../src/app');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { createUser, createProject } = require('../helpers/fixtures');

let admin, pmA, pmB, buA, boA, buB;
const as = (user) => ({
  get: (u) => request(app).get(u).set('Authorization', bearer(user)),
  post: (u, b) => request(app).post(u).set('Authorization', bearer(user)).send(b),
});

beforeEach(async () => {
  await resetDb();
  failNext = false;
  brevo.sendTransactionalEmail.mockReset();
  brevo.sendTransactionalEmail.mockImplementation(async (payload) => {
    if (failNext) {
      failNext = false;
      payload.__failed = true;
      throw Object.assign(new Error('boom'), { response: { status: 401, data: { message: 'API Key is not enabled' } } });
    }
    return { messageId: '<msg@test>' };
  });
  admin = await createUser('admin');
  pmA = await createUser('pm_ba');
  pmB = await createUser('pm_ba');
  buA = await createUser('business_user');
  boA = await createUser('business_owner');
  buB = await createUser('business_user');
  await createProject({ pm: pmA, members: [buA, boA] });
  await createProject({ pm: pmB, members: [buB] });
});

afterAll(closeDb);

test('recipients: people who share a project, plus admins; never yourself or other clients', async () => {
  const res = await as(buA).get('/api/v1/messages/recipients');
  expect(res.status).toBe(200);
  const ids = res.body.data.map((u) => u.id).sort();
  expect(ids).toEqual([admin.id, pmA.id, boA.id].sort());
  expect(res.body.data[0]).toEqual(expect.objectContaining({ displayName: expect.any(String), role: expect.any(String), email: expect.any(String) }));
});

test('admins can reach everyone else', async () => {
  const ids = (await as(admin).get('/api/v1/messages/recipients')).body.data.map((u) => u.id).sort();
  expect(ids).toEqual([pmA.id, pmB.id, buA.id, boA.id, buB.id].sort());
});

test('sending emails each recipient via Brevo with reply-to set to the sender, and records it', async () => {
  const res = await as(buA).post('/api/v1/messages', {
    recipient_ids: [pmA.id, boA.id],
    subject: 'Login test blocked',
    body: 'The staging login page is down.\nCan you check?',
  });
  expect(res.status).toBe(201);
  expect(res.body.data).toMatchObject({ sent: 2, failed: 0 });

  expect(sentPayloads()).toHaveLength(2);
  expect(sentPayloads().map((p) => p.to[0].email).sort()).toEqual([pmA.email, boA.email].sort());
  expect(sentPayloads()[0].replyTo).toEqual({ email: buA.email, name: buA.display_name });
  expect(sentPayloads()[0].subject).toBe('Login test blocked');
  expect(sentPayloads()[0].htmlContent).toContain('The staging login page is down.<br>');

  const rows = (await pool.query('SELECT * FROM user_messages ORDER BY recipient_email')).rows;
  expect(rows).toHaveLength(2);
  expect(rows.every((r) => r.sender_id === buA.id && r.delivery_status === 'sent')).toBe(true);

  const log = await pool.query(`SELECT * FROM audit_logs WHERE action = 'message.sent'`);
  expect(log.rows).toHaveLength(1);
  expect(log.rows[0].metadata).toMatchObject({ recipient_count: 2, subject: 'Login test blocked' });
});

test('message bodies are escaped, not rendered as HTML', async () => {
  await as(buA).post('/api/v1/messages', { recipient_ids: [pmA.id], subject: 'Hi', body: '<script>alert(1)</script>' });
  expect(sentPayloads()[0].htmlContent).not.toContain('<script>');
  expect(sentPayloads()[0].htmlContent).toContain('&lt;script&gt;');
});

test('you cannot email someone outside your projects', async () => {
  const res = await as(buA).post('/api/v1/messages', { recipient_ids: [buB.id], subject: 'Hi', body: 'Hello' });
  expect(res.status).toBe(403);
  expect(sentPayloads()).toHaveLength(0);
});

test('subject, body and recipients are validated', async () => {
  expect((await as(buA).post('/api/v1/messages', { recipient_ids: [], subject: 'x', body: 'y' })).status).toBe(400);
  expect((await as(buA).post('/api/v1/messages', { recipient_ids: [pmA.id], subject: '', body: 'y' })).status).toBe(400);
  expect((await as(buA).post('/api/v1/messages', { recipient_ids: [pmA.id], subject: 'x', body: '' })).status).toBe(400);
  expect((await as(buA).post('/api/v1/messages', { recipient_ids: [buA.id], subject: 'x', body: 'y' })).status).toBe(400);
  expect(sentPayloads()).toHaveLength(0);
});

test('a Brevo failure is recorded and reported per recipient', async () => {
  failNext = true;
  const res = await as(buA).post('/api/v1/messages', { recipient_ids: [pmA.id, boA.id], subject: 'x', body: 'y' });
  expect(res.status).toBe(201);
  expect(res.body.data).toMatchObject({ sent: 1, failed: 1 });
  const failed = (await pool.query(`SELECT * FROM user_messages WHERE delivery_status = 'failed'`)).rows;
  expect(failed).toHaveLength(1);
  expect(failed[0].error_details).toMatch(/API Key is not enabled/);
});

test('sent history lists only your own messages, newest first', async () => {
  await as(buA).post('/api/v1/messages', { recipient_ids: [pmA.id], subject: 'First', body: 'a' });
  await as(buA).post('/api/v1/messages', { recipient_ids: [boA.id], subject: 'Second', body: 'b' });
  await as(pmA).post('/api/v1/messages', { recipient_ids: [buA.id], subject: 'Not mine', body: 'c' });

  const res = await as(buA).get('/api/v1/messages/sent');
  expect(res.status).toBe(200);
  expect(res.body.data.map((m) => m.subject)).toEqual(['Second', 'First']);
  expect(res.body.data[0]).toMatchObject({ recipient: { id: boA.id }, deliveryStatus: 'sent' });
});
