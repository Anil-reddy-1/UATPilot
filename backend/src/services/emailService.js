/**
 * Centralized Email Service
 * - Validates recipients
 * - Builds Brevo payloads (configured templateId + params OR HTML content)
 * - Retries transient Brevo errors with exponential backoff
 * - Queues failed deliveries in Redis for background retry without blocking business flows
 * - Updates notification delivery state in PostgreSQL
 */

const brevoConfig = require('../config/brevo');
const config = require('../config/env');
const notificationModel = require('../models/notificationModel');
const emailTemplateService = require('./emailTemplateService');
const redisService = require('./redisService');
const logger = require('../utils/logger');

const EMAIL_RETRY_QUEUE_KEY = 'email:retry:queue';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(email) {
  return typeof email === 'string' && EMAIL_REGEX.test(email.trim());
}

function isTransientError(error) {
  const status = error?.response?.status;
  if (!status) return true; // Network / timeout errors are transient
  return status === 429 || status >= 500;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Build the Brevo /v3/smtp/email payload.
 * Uses BREVO templateId + params when configured; otherwise sends htmlContent + subject.
 */
function buildBrevoPayload({ to, toName, subject, htmlContent, templateId, params, replyTo }) {
  const payload = {
    sender: brevoConfig.getSender(),
    to: [
      {
        email: to.trim(),
        name: toName || to.trim(),
      },
    ],
  };

  if (replyTo && isValidEmail(replyTo.email)) {
    payload.replyTo = { email: replyTo.email.trim(), name: replyTo.name || replyTo.email.trim() };
  }

  if (templateId) {
    payload.templateId = Number(templateId);
    payload.params = params || {};
  } else {
    payload.subject = subject;
    payload.htmlContent = htmlContent;
  }

  return payload;
}

/**
 * Enqueue a failed email delivery in Redis for later retry.
 * Never marks the email as sent.
 */
async function enqueueEmailRetry(job) {
  try {
    if (!redisService.isRedisAvailable || !redisService.isRedisAvailable()) {
      return false;
    }
    const client = redisService.getClient ? redisService.getClient() : null;
    if (!client) return false;
    await client.rPush(EMAIL_RETRY_QUEUE_KEY, JSON.stringify(job));
    logger.warn('Email delivery queued for retry', {
      notificationId: job.notificationId,
      to: job.to,
      type: job.type,
      retryCount: job.retryCount,
    });
    return true;
  } catch (err) {
    logger.warn('Failed to enqueue email retry in Redis', { error: err.message });
    return false;
  }
}

/**
 * Deliver an email immediately with short transient retries, updating notification tracking.
 *
 * @param {Object} options
 * @param {string} [options.notificationId] - Existing notification UUID in DB
 * @param {string} options.type - EMAIL_TYPES value
 * @param {string} options.to - Recipient email
 * @param {string} [options.toName] - Recipient display name
 * @param {Object} options.data - Template parameters
 * @param {number} [options.initialRetryCount=0]
 * @returns {Promise<{ success: boolean, status: string, messageId?: string, error?: string }>}
 */
async function sendTemplatedEmail({
  notificationId = null,
  type,
  to,
  toName,
  data,
  initialRetryCount = 0,
  replyTo = null,
  queueOnFailure = true,
}) {
  if (!isValidEmail(to)) {
    const errMsg = `Invalid recipient email address: ${to}`;
    logger.warn(errMsg, { type, notificationId });
    if (notificationId) {
      await notificationModel.updateNotificationDelivery(notificationId, {
        deliveryStatus: 'failed',
        errorDetails: errMsg,
      });
    }
    return { success: false, status: 'failed', error: errMsg };
  }

  const built = emailTemplateService.buildEmail(type, {
    ...data,
    recipientName: toName || data?.recipientName || to,
  });

  if (!brevoConfig.isBrevoConfigured()) {
    const errMsg = 'Brevo API key or sender email not configured';
    logger.warn(errMsg, { type, to, notificationId });
    if (notificationId) {
      await notificationModel.updateNotificationDelivery(notificationId, {
        deliveryStatus: 'failed',
        errorDetails: errMsg,
      });
    }
    return { success: false, status: 'failed', error: errMsg };
  }

  const payload = buildBrevoPayload({
    to,
    toName,
    subject: built.subject,
    htmlContent: built.htmlContent,
    templateId: built.templateId,
    params: built.params,
    replyTo,
  });

  const maxAttempts = Math.max(1, config.brevo?.maxRetries || 3);
  const baseDelayMs = config.brevo?.retryBaseDelayMs ?? 500;
  let lastError = null;
  let attempts = initialRetryCount;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await brevoConfig.sendTransactionalEmail(payload);

      if (notificationId) {
        await notificationModel.updateNotificationDelivery(notificationId, {
          deliveryStatus: 'sent',
          brevoMessageId: result.messageId || 'sent',
          sentAt: new Date(),
          retryCount: attempts,
          errorDetails: null,
        });
      }

      logger.info('Brevo email sent successfully', {
        type,
        to,
        notificationId,
        messageId: result.messageId,
      });

      return {
        success: true,
        status: 'sent',
        messageId: result.messageId,
      };
    } catch (error) {
      attempts += 1;
      lastError = error.response?.data?.message || error.message;

      logger.warn('Brevo email send attempt failed', {
        type,
        to,
        notificationId,
        attempt,
        maxAttempts,
        error: lastError,
      });

      if (!isTransientError(error) || attempt === maxAttempts) {
        break;
      }

      if (baseDelayMs > 0) {
        await sleep(baseDelayMs * Math.pow(2, attempt - 1));
      }
    }
  }

  // Record failure — never mark as sent
  const queued = queueOnFailure && await enqueueEmailRetry({
    notificationId,
    type,
    to,
    toName,
    data,
    retryCount: attempts,
    lastError,
    queuedAt: new Date().toISOString(),
  });

  if (notificationId) {
    await notificationModel.updateNotificationDelivery(notificationId, {
      deliveryStatus: queued ? 'queued' : 'failed',
      retryCount: attempts,
      errorDetails: lastError,
    });
  }

  logger.error('Brevo email delivery failed after retries', {
    type,
    to,
    notificationId,
    attempts,
    queuedForRetry: queued,
    error: lastError,
  });

  return {
    success: false,
    status: queued ? 'queued' : 'failed',
    error: lastError,
  };
}

/**
 * Drain queued email retries from Redis (called by background worker).
 * Caps max retry count at 5 before marking permanently failed.
 */
async function processEmailRetryQueue(batchSize = 20) {
  if (!redisService.isRedisAvailable || !redisService.isRedisAvailable()) {
    return { processed: 0, sent: 0, failed: 0 };
  }
  const client = redisService.getClient ? redisService.getClient() : null;
  if (!client) {
    return { processed: 0, sent: 0, failed: 0 };
  }

  let processed = 0;
  let sent = 0;
  let failed = 0;

  for (let i = 0; i < batchSize; i++) {
    let raw;
    try {
      raw = await client.lPop(EMAIL_RETRY_QUEUE_KEY);
    } catch (err) {
      logger.warn('Failed to pop from email retry queue', { error: err.message });
      break;
    }
    if (!raw) break;

    processed++;
    let job;
    try {
      job = JSON.parse(raw);
    } catch {
      failed++;
      continue;
    }

    if ((job.retryCount || 0) >= 5) {
      if (job.notificationId) {
        await notificationModel.updateNotificationDelivery(job.notificationId, {
          deliveryStatus: 'failed',
          retryCount: job.retryCount,
          errorDetails: `Max retries exceeded: ${job.lastError || 'Unknown error'}`,
        });
      }
      failed++;
      continue;
    }

    // Re-attempt single delivery without re-queuing infinitely inside this loop if still failing
    try {
      const built = emailTemplateService.buildEmail(job.type, {
        ...job.data,
        recipientName: job.toName || job.data?.recipientName || job.to,
      });
      const payload = buildBrevoPayload({
        to: job.to,
        toName: job.toName,
        subject: built.subject,
        htmlContent: built.htmlContent,
        templateId: built.templateId,
        params: built.params,
      });
      const result = await brevoConfig.sendTransactionalEmail(payload);
      if (job.notificationId) {
        await notificationModel.updateNotificationDelivery(job.notificationId, {
          deliveryStatus: 'sent',
          brevoMessageId: result.messageId || 'sent',
          sentAt: new Date(),
          retryCount: (job.retryCount || 0) + 1,
          errorDetails: null,
        });
      }
      sent++;
    } catch (err) {
      const nextRetryCount = (job.retryCount || 0) + 1;
      const errMsg = err.response?.data?.message || err.message;
      if (nextRetryCount < 5 && isTransientError(err)) {
        await client.rPush(
          EMAIL_RETRY_QUEUE_KEY,
          JSON.stringify({ ...job, retryCount: nextRetryCount, lastError: errMsg })
        );
      } else if (job.notificationId) {
        await notificationModel.updateNotificationDelivery(job.notificationId, {
          deliveryStatus: 'failed',
          retryCount: nextRetryCount,
          errorDetails: errMsg,
        });
      }
      failed++;
    }
  }

  return { processed, sent, failed };
}

module.exports = {
  EMAIL_RETRY_QUEUE_KEY,
  isValidEmail,
  isTransientError,
  buildBrevoPayload,
  sendTemplatedEmail,
  processEmailRetryQueue,
};
