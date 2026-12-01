/**
 * Jira Cloud webhook signature check.
 *
 * Jira signs webhooks registered with a secret: header
 *   X-Hub-Signature: sha256=<hex HMAC-SHA256 of the raw request body>
 * The comparison must use the exact bytes received (not re-serialised JSON).
 */
const crypto = require('crypto');

const HEX_SHA256 = /^[0-9a-f]{64}$/i;

function verifyJiraSignature(rawBody, header, secret) {
  if (!secret || !Buffer.isBuffer(rawBody) || typeof header !== 'string') return false;
  if (!header.startsWith('sha256=')) return false;
  const provided = header.slice('sha256='.length);
  if (!HEX_SHA256.test(provided)) return false;

  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest();
  const given = Buffer.from(provided, 'hex');
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

module.exports = { verifyJiraSignature };
