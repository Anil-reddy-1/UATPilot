const { mockAuth, bearer } = require('../helpers/auth');
mockAuth();

const request = require('supertest');
const app = require('../../src/app');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { createUser, createProject } = require('../helpers/fixtures');

const api = (user) => ({
  get: (url) => request(app).get(url).set('Authorization', bearer(user)),
  post: (url, body) => request(app).post(url).set('Authorization', bearer(user)).send(body),
  del: (url) => request(app).delete(url).set('Authorization', bearer(user)),
});

let admin, pm, otherPm, tester, owner, outsider, project;
const url = () => `/api/v1/projects/${project.id}/messages`;

beforeEach(async () => {
  await resetDb();
  admin = await createUser('admin');
  pm = await createUser('pm_ba');
  otherPm = await createUser('pm_ba');
  tester = await createUser('business_user');
  owner = await createUser('business_owner');
  outsider = await createUser('business_user');
  project = await createProject({ pm, members: [tester, owner] });
});

afterAll(closeDb);

describe('access', () => {
  test('PM, members and admin can post and read; everyone sees the same thread', async () => {
    for (const [user, text] of [[pm, 'Kickoff today'], [tester, 'Found a bug'], [owner, 'Thanks'], [admin, 'Noted']]) {
      const res = await api(user).post(url(), { body: text });
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({ body: text, deleted: false, author: { id: user.id } });
      expect(res.body.data.authorId).toBeUndefined();
    }
    const res = await api(tester).get(url());
    expect(res.status).toBe(200);
    expect(res.body.data.messages.map((m) => m.body)).toEqual(['Kickoff today', 'Found a bug', 'Thanks', 'Noted']);
    expect(res.body.data.serverTime).toBeTruthy();
  });

  test('outsiders and other PMs get 404 for read and post', async () => {
    for (const user of [outsider, otherPm]) {
      expect((await api(user).get(url())).status).toBe(404);
      expect((await api(user).post(url(), { body: 'hi' })).status).toBe(404);
    }
  });

  test('removed member loses access', async () => {
    await pool.query('DELETE FROM project_members WHERE project_id = $1 AND user_id = $2', [project.id, tester.id]);
    expect((await api(tester).get(url())).status).toBe(404);
  });
});

describe('validation', () => {
  test('empty, whitespace-only and over-long messages are rejected', async () => {
    expect((await api(tester).post(url(), { body: '' })).status).toBe(400);
    expect((await api(tester).post(url(), { body: '   ' })).status).toBe(400);
    expect((await api(tester).post(url(), { body: 'x'.repeat(4001) })).status).toBe(400);
    expect((await api(tester).post(url(), {})).status).toBe(400);
  });

  test('message text is trimmed', async () => {
    const res = await api(tester).post(url(), { body: '  hello  ' });
    expect(res.body.data.body).toBe('hello');
  });

  test('bad cursors → 400', async () => {
    expect((await api(tester).get(`${url()}?after=not-a-date`)).status).toBe(400);
    expect((await api(tester).get(`${url()}?before=nope`)).status).toBe(400);
  });
});

describe('history and polling', () => {
  test('pages back through history with before', async () => {
    for (let i = 1; i <= 5; i++) await api(tester).post(url(), { body: `m${i}` });
    const page1 = await api(tester).get(`${url()}?limit=2`);
    expect(page1.body.data.messages.map((m) => m.body)).toEqual(['m4', 'm5']);
    expect(page1.body.data.hasMore).toBe(true);

    const page2 = await api(tester).get(`${url()}?limit=2&before=${page1.body.data.messages[0].id}`);
    expect(page2.body.data.messages.map((m) => m.body)).toEqual(['m2', 'm3']);

    const page3 = await api(tester).get(`${url()}?limit=2&before=${page2.body.data.messages[0].id}`);
    expect(page3.body.data.messages.map((m) => m.body)).toEqual(['m1']);
    expect(page3.body.data.hasMore).toBe(false);
  });

  test('poll with after returns new messages and deletions', async () => {
    const first = await api(tester).post(url(), { body: 'old' });
    // Age the existing message past the overlap window.
    await pool.query(`UPDATE project_messages SET created_at = now() - interval '5 minutes', updated_at = now() - interval '5 minutes'`);
    const snapshot = await api(owner).get(url());
    const after = snapshot.body.data.serverTime;

    let poll = await api(owner).get(`${url()}?after=${encodeURIComponent(after)}`);
    expect(poll.body.data.messages).toEqual([]);

    await api(pm).post(url(), { body: 'new' });
    await api(tester).del(`${url()}/${first.body.data.id}`);

    poll = await api(owner).get(`${url()}?after=${encodeURIComponent(after)}`);
    const byBody = poll.body.data.messages.map((m) => ({ id: m.id, body: m.body, deleted: m.deleted }));
    expect(byBody).toEqual(expect.arrayContaining([
      { id: first.body.data.id, body: null, deleted: true },
      expect.objectContaining({ body: 'new', deleted: false }),
    ]));

    // Deleted messages drop out of history.
    const history = await api(owner).get(url());
    expect(history.body.data.messages.map((m) => m.body)).toEqual(['new']);
  });
});

describe('deleting', () => {
  test('author can delete own message; others cannot', async () => {
    const msg = (await api(tester).post(url(), { body: 'mine' })).body.data;
    expect((await api(owner).del(`${url()}/${msg.id}`)).status).toBe(403);
    const res = await api(tester).del(`${url()}/${msg.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: msg.id, deleted: true, body: null });
    expect((await api(tester).del(`${url()}/${msg.id}`)).status).toBe(404);
  });

  test('project PM and admin can remove anyone\'s message', async () => {
    const a = (await api(tester).post(url(), { body: 'a' })).body.data;
    const b = (await api(owner).post(url(), { body: 'b' })).body.data;
    expect((await api(pm).del(`${url()}/${a.id}`)).status).toBe(200);
    expect((await api(admin).del(`${url()}/${b.id}`)).status).toBe(200);
  });

  test('a message id from another project → 404', async () => {
    const other = await createProject({ pm, members: [tester] });
    const msg = (await api(tester).post(`/api/v1/projects/${other.id}/messages`, { body: 'elsewhere' })).body.data;
    expect((await api(pm).del(`${url()}/${msg.id}`)).status).toBe(404);
  });
});
