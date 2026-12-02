/**
 * User-to-user email messages
 * Base path: /api/v1/messages
 * Roles: every signed-in role. Who you can reach is decided in messageService.
 */

const express = require('express');
const { authenticate } = require('../middleware/auth');
const { directMessageLimiter } = require('../middleware/rateLimiter');
const messageService = require('../services/messageService');
const response = require('../utils/response');

const router = express.Router();

/** GET /api/v1/messages/recipients — people you can email */
router.get('/recipients', authenticate, async (req, res, next) => {
  try {
    const data = await messageService.listRecipients(req.user);
    return response.success(res, { data, message: 'Recipients retrieved' });
  } catch (error) {
    return next(error);
  }
});

/** GET /api/v1/messages/sent — your sent messages, newest first */
router.get('/sent', authenticate, async (req, res, next) => {
  try {
    const data = await messageService.listSent(req.user, { limit: req.query.limit });
    return response.success(res, { data, message: 'Sent messages retrieved' });
  } catch (error) {
    return next(error);
  }
});

/**
 * POST /api/v1/messages — email one or more users
 * Body: { recipient_ids: string[], subject: string, body: string }
 */
router.post('/', authenticate, directMessageLimiter, async (req, res, next) => {
  try {
    const { recipient_ids: recipientIds, subject, body } = req.body || {};
    const data = await messageService.sendMessage(req.user, { recipientIds, subject, body });
    return response.success(res, {
      data,
      statusCode: 201,
      message: data.failed ? `Sent to ${data.sent}, failed for ${data.failed}` : 'Message sent',
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
