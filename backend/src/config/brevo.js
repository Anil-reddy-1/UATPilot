/**
 * Brevo Configuration & Transactional Email API Client
 * Official REST API v3: https://developers.brevo.com/reference/sendtransacemail
 */

const axios = require('axios');
const config = require('./env');
const logger = require('../utils/logger');

const BREVO_API_BASE_URL = 'https://api.brevo.com/v3';
const BREVO_SMTP_ENDPOINT = '/smtp/email';

/**
 * Create a configured Axios instance for Brevo REST API v3.
 * Reads API key dynamically from config/process.env so test overrides apply cleanly.
 *
 * @returns {import('axios').AxiosInstance}
 */
function createBrevoClient() {
  const apiKey = config.brevo.apiKey || process.env.BREVO_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('BREVO_API_KEY is not configured');
  }

  return axios.create({
    baseURL: BREVO_API_BASE_URL,
    headers: {
      'api-key': apiKey.trim(),
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    timeout: 10000,
  });
}

/**
 * Check whether Brevo credentials are configured.
 *
 * @returns {boolean}
 */
function isBrevoConfigured() {
  const apiKey = config.brevo.apiKey || process.env.BREVO_API_KEY;
  const senderEmail = config.brevo.senderEmail || process.env.BREVO_SENDER_EMAIL;
  return Boolean(apiKey && apiKey.trim() && senderEmail && senderEmail.trim());
}

/**
 * Get the configured sender object for Brevo payloads.
 *
 * @returns {{ name: string, email: string }}
 */
function getSender() {
  return {
    name: config.brevo.senderName || process.env.BREVO_SENDER_NAME || 'UATPilot',
    email: config.brevo.senderEmail || process.env.BREVO_SENDER_EMAIL || 'noreply@uatpilot.com',
  };
}

/**
 * Send a transactional email payload via Brevo /v3/smtp/email.
 *
 * @param {Object} payload - Brevo transactional email payload
 * @returns {Promise<{ messageId: string, data: Object }>}
 */
async function sendTransactionalEmail(payload) {
  const client = createBrevoClient();
  const response = await client.post(BREVO_SMTP_ENDPOINT, payload);
  return {
    messageId: response.data?.messageId || null,
    data: response.data,
  };
}

/**
 * Verify Brevo API key by querying /v3/account.
 *
 * @returns {Promise<boolean>}
 */
async function verifyConnection() {
  if (!isBrevoConfigured()) {
    logger.warn('Brevo API key or sender email not configured');
    return false;
  }

  try {
    const client = createBrevoClient();
    const response = await client.get('/account', { timeout: 5000 });
    logger.info('Brevo connection verified', {
      email: response.data?.email,
      plan: response.data?.plan?.[0]?.type || response.data?.plan?.type,
    });
    return true;
  } catch (error) {
    logger.error('Brevo connection verification failed', {
      error: error.response?.data?.message || error.message,
    });
    return false;
  }
}

/*
 * Live check of whether Brevo would let us send email, for the health endpoint.
 * It posts an empty body to the send endpoint: Brevo rejects that with 400
 * (missing parameters) only after the key, its permissions and the caller's IP
 * have all been accepted, so no email is sent and a 400 means "can send".
 * 401/403 mean a disabled key, an unauthorised IP or a key without send rights.
 * Cached so a busy health check doesn't call Brevo on every request.
 */
const CONNECTION_CACHE_MS = 5 * 60 * 1000;
let connectionCache = null; // { at, result }

function resetConnectionCache() {
  connectionCache = null;
}

/**
 * @param {{ client?: { get: Function } }} [options] - injectable HTTP client (tests)
 * @returns {Promise<{ ok: boolean, message: string|null, statusCode: number|null }>}
 */
async function checkConnection({ client } = {}) {
  if (connectionCache && Date.now() - connectionCache.at < CONNECTION_CACHE_MS) {
    return connectionCache.result;
  }
  let result;
  try {
    await (client || createBrevoClient()).post(BREVO_SMTP_ENDPOINT, {}, { timeout: 5000 });
    result = { ok: true, message: null, statusCode: 200 };
  } catch (error) {
    const statusCode = error.response?.status ?? null;
    result =
      statusCode === 400
        ? { ok: true, message: null, statusCode }
        : { ok: false, message: error.response?.data?.message || error.message, statusCode };
    if (!result.ok) logger.warn('Brevo connection check failed', result);
  }
  connectionCache = { at: Date.now(), result };
  return result;
}

module.exports = {
  checkConnection,
  resetConnectionCache,
  BREVO_API_BASE_URL,
  BREVO_SMTP_ENDPOINT,
  createBrevoClient,
  isBrevoConfigured,
  getSender,
  sendTransactionalEmail,
  verifyConnection,
};
