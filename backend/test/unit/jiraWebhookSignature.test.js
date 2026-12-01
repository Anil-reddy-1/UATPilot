const crypto = require('crypto');
const { verifyJiraSignature } = require('../../src/services/jiraWebhookSignature');

const secret = 's3cret';
const body = Buffer.from('{"webhookEvent":"jira:issue_updated","a":1}');
const sign = (b, s) => 'sha256=' + crypto.createHmac('sha256', s).update(b).digest('hex');

test('valid signature → true', () => {
  expect(verifyJiraSignature(body, sign(body, secret), secret)).toBe(true);
});

test('upper-case hex in the header is accepted', () => {
  const h = sign(body, secret);
  expect(verifyJiraSignature(body, 'sha256=' + h.slice(7).toUpperCase(), secret)).toBe(true);
});

test('signed with another secret → false', () => {
  expect(verifyJiraSignature(body, sign(body, 'other'), secret)).toBe(false);
});

test('body changed by one byte → false', () => {
  const changed = Buffer.from(body.toString().replace('1', '2'));
  expect(verifyJiraSignature(changed, sign(body, secret), secret)).toBe(false);
});

test.each([undefined, '', 'sha256=', 'sha1=abcd', 'sha256=zz', 'sha256=' + 'a'.repeat(10000), ['sha256=x']])(
  'bad header %p → false without throwing',
  (header) => {
    expect(verifyJiraSignature(body, header, secret)).toBe(false);
  }
);

test('empty secret or missing body → false', () => {
  expect(verifyJiraSignature(body, sign(body, ''), '')).toBe(false);
  expect(verifyJiraSignature(undefined, sign(body, secret), secret)).toBe(false);
});
