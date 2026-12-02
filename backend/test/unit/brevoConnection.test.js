/**
 * Brevo connection check used by /api/v1/health: it must reflect what Brevo
 * actually says about the API key, not just whether the env vars are set.
 */
process.env.BREVO_API_KEY = 'xkeysib-test';
process.env.BREVO_SENDER_EMAIL = 'noreply@example.com';

const brevo = require('../../src/config/brevo');

const rejecting = (status, message) => ({
  post: jest.fn().mockRejectedValue(Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status, data: { message } },
  })),
});
// Brevo answers an empty send request with 400 once the key, permissions and IP are accepted.
const accepting = () => rejecting(400, 'missing parameter');

beforeEach(() => brevo.resetConnectionCache());

test('reports Brevo\'s own error when the key is rejected', async () => {
  const result = await brevo.checkConnection({ client: rejecting(401, 'API Key is not enabled') });
  expect(result).toEqual({ ok: false, message: 'API Key is not enabled', statusCode: 401 });
});

test('reports ok when Brevo accepts the key (400 for the empty probe)', async () => {
  const result = await brevo.checkConnection({ client: accepting() });
  expect(result).toEqual({ ok: true, message: null, statusCode: 400 });
});

test('an unauthorised IP is reported as a failure', async () => {
  const result = await brevo.checkConnection({
    client: rejecting(401, 'We have detected you are using an unrecognised IP address 1.2.3.4.'),
  });
  expect(result.ok).toBe(false);
  expect(result.message).toMatch(/unrecognised IP/);
});

test('a key without send permission is reported as a failure', async () => {
  const result = await brevo.checkConnection({ client: rejecting(403, 'api key is not authorized for resource "smtp"') });
  expect(result).toMatchObject({ ok: false, statusCode: 403 });
});

test('caches the answer so the health endpoint does not call Brevo every time', async () => {
  const client = accepting();
  await brevo.checkConnection({ client });
  await brevo.checkConnection({ client });
  expect(client.post).toHaveBeenCalledTimes(1);
});

test('a network failure is reported, not thrown', async () => {
  const client = { post: jest.fn().mockRejectedValue(new Error('getaddrinfo ENOTFOUND api.brevo.com')) };
  const result = await brevo.checkConnection({ client });
  expect(result.ok).toBe(false);
  expect(result.message).toMatch(/ENOTFOUND/);
});
