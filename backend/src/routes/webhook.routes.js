/**
 * Inbound webhooks — base path /api/v1/webhooks
 * Mounted before the general per-IP limiter (Jira sends from shared IPs).
 */
const express = require('express');
const jiraWebhookController = require('../controller/jiraWebhookController');
const { jiraWebhookLimiter } = require('../middleware/rateLimiter');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

/**
 * POST /api/v1/webhooks/jira
 * Signed by Jira (X-Hub-Signature: sha256=...). No user authentication.
 */
// Jira issue payloads can be large; keep the exact bytes for the signature check
const jiraBodyParser = express.json({ limit: '1mb', verify: (req, _res, buf) => { req.rawBody = buf; } });

router.post('/jira', jiraWebhookLimiter, jiraBodyParser, jiraWebhookController.receive);

/**
 * GET /api/v1/webhooks/jira/status
 * Setup and delivery health for the admin Integrations page.
 */
router.get('/jira/status', authenticate, requireRole('admin'), jiraWebhookController.status);

module.exports = router;
