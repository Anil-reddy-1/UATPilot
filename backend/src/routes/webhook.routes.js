/**
 * Inbound webhooks — base path /api/v1/webhooks
 * Mounted before the general per-IP limiter (Jira sends from shared IPs).
 */
const express = require('express');
const jiraWebhookController = require('../controller/jiraWebhookController');
const { jiraWebhookLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

/**
 * POST /api/v1/webhooks/jira
 * Signed by Jira (X-Hub-Signature: sha256=...). No user authentication.
 */
router.post('/jira', jiraWebhookLimiter, jiraWebhookController.receive);

module.exports = router;
