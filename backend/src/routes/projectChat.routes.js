/**
 * Project chat routes — base path /api/v1/projects/:id/messages
 * Mounted before the general per-IP limiter (see app.js); uses per-user limits.
 * Access: anyone with project access (enforced in projectChatService).
 */
const express = require('express');
const Joi = require('joi');
const chatController = require('../controller/projectChatController');
const validate = require('../middleware/validate');
const { authenticate, requireRole } = require('../middleware/auth');
const { chatReadLimiter, chatWriteLimiter } = require('../middleware/rateLimiter');
const { VALID_ROLES } = require('../constants/roles');

const router = express.Router({ mergeParams: true });

const validatePostMessage = validate(Joi.object({
  body: Joi.string().trim().min(1).max(4000).required(),
}));

// Query params (before/after/limit) are checked in projectChatService:
// Express 5's req.query is read-only, so validate(..., 'query') can't rewrite it.

router.get('/', authenticate, requireRole(...VALID_ROLES), chatReadLimiter, chatController.listMessages);
router.post('/', authenticate, requireRole(...VALID_ROLES), chatWriteLimiter, validatePostMessage, chatController.postMessage);
router.post('/read', authenticate, requireRole(...VALID_ROLES), chatReadLimiter, chatController.markRead);
router.delete('/:messageId', authenticate, requireRole(...VALID_ROLES), chatWriteLimiter, chatController.deleteMessage);

/**
 * GET /api/v1/chat/unread — unread message counts across the user's projects.
 * Polled by the app shell for badges.
 */
const unreadRouter = express.Router();
unreadRouter.get('/', authenticate, requireRole(...VALID_ROLES), chatReadLimiter, chatController.unreadCounts);

module.exports = router;
module.exports.unreadRouter = unreadRouter;
