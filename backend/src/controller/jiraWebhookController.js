/**
 * Jira webhook controller.
 *
 * 503 when no secret is configured (never accept unsigned calls), 401 for a bad
 * signature, 200 for anything handled or deliberately ignored, 500 on a
 * processing error so Jira retries.
 */
const config = require('../config/env');
const { verifyJiraSignature } = require('../services/jiraWebhookSignature');
const jiraWebhookService = require('../services/jiraWebhookService');
const webhookDeliveryModel = require('../models/webhookDeliveryModel');
const logger = require('../utils/logger');

const SOURCE = 'jira';

async function receive(req, res) {
  const secret = config.jira && config.jira.webhookSecret;
  if (!secret) {
    return res.status(503).json({ error: { code: 'WEBHOOK_DISABLED', message: 'Jira webhook secret is not configured' } });
  }

  const deliveryId = req.get('X-Atlassian-Webhook-Identifier') || null;
  if (!verifyJiraSignature(req.rawBody, req.get('X-Hub-Signature'), secret)) {
    await webhookDeliveryModel.record({ source: SOURCE, deliveryId, outcome: 'rejected' }).catch(() => {});
    logger.warn('Jira webhook rejected: bad signature', { deliveryId });
    return res.status(401).json({ error: { code: 'INVALID_SIGNATURE', message: 'Invalid webhook signature' } });
  }

  const payload = req.body || {};
  const event = payload.webhookEvent || null;
  const issueKey = (payload.issue && payload.issue.key) || null;

  try {
    if (await webhookDeliveryModel.isDone(SOURCE, deliveryId)) {
      await webhookDeliveryModel.record({ source: SOURCE, event, issueKey, outcome: 'duplicate' });
      return res.status(200).json({ outcome: 'duplicate' });
    }

    const result = await jiraWebhookService.handle(payload);
    const recorded = await webhookDeliveryModel.record({
      source: SOURCE,
      deliveryId,
      event,
      issueKey,
      outcome: result.outcome,
    });
    // A concurrent copy of the same delivery got there first
    if (!recorded) return res.status(200).json({ outcome: 'duplicate' });
    return res.status(200).json({ outcome: result.outcome });
  } catch (error) {
    logger.error('Jira webhook processing failed', { deliveryId, issueKey, error: error.message });
    await webhookDeliveryModel
      .record({ source: SOURCE, deliveryId, event, issueKey, outcome: 'failed', error: error.message })
      .catch(() => {});
    return res.status(500).json({ error: { code: 'WEBHOOK_FAILED', message: 'Processing failed; Jira will retry' } });
  }
}

/**
 * GET /api/v1/webhooks/jira/status (admin)
 */
async function status(req, res, next) {
  try {
    const { getMonitorStatus } = require("../services/issueMonitorService");
    const summary = await webhookDeliveryModel.summary(SOURCE);
    return res.status(200).json({
      success: true,
      data: {
        secretConfigured: Boolean(config.jira && config.jira.webhookSecret),
        pollIntervalMinutes: getMonitorStatus().pollIntervalMinutes,
        // Filter to paste into the Jira webhook so only UAT issues are sent
        jql: `project = ${config.jira.projectKey || 'YOURKEY'} AND labels = "${config.jira.uatLabel}"`,
        ...summary,
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { receive, status };
