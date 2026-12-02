/**
 * Project chat — one channel per project.
 *
 * Who can read and post: anyone with project access (admin ∪ PM ∪ members).
 * Who can delete: the author, the project PM, or an admin.
 *
 * Clients keep up to date by polling with `after` = the `serverTime` of their
 * previous response. Rows are matched on updated_at with an overlap window,
 * because a row's timestamp is taken when its transaction starts, not when it
 * commits; clients merge by id so the overlap never shows a message twice.
 */
const access = require('./projectAccess');
const messageModel = require('../models/projectMessageModel');
const { NotFoundError, ForbiddenError, BadRequestError } = require('../utils/error');

const PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;
const POLL_LIMIT = 200;
const POLL_OVERLAP_MS = 30 * 1000;

async function listMessages(projectId, user, { before, after, limit } = {}) {
  await access.assertProjectAccess(user, projectId);
  const serverTime = await messageModel.now();

  if (after) {
    const afterDate = new Date(after);
    if (Number.isNaN(afterDate.getTime())) throw new BadRequestError('Invalid "after" timestamp');
    const since = new Date(afterDate.getTime() - POLL_OVERLAP_MS);
    const messages = await messageModel.listChangedSince(projectId, since, POLL_LIMIT);
    // Too far behind to patch up incrementally: tell the client to reload.
    if (messages.length >= POLL_LIMIT) return { messages: [], serverTime, reset: true };
    return { messages, serverTime, reset: false };
  }

  if (before && !access.isUuid(before)) throw new BadRequestError('Invalid "before" message id');
  const size = Math.min(Math.max(parseInt(limit, 10) || PAGE_SIZE, 1), MAX_PAGE_SIZE);
  const messages = await messageModel.listRecent(projectId, { limit: size, beforeId: before || null });
  return { messages, serverTime, hasMore: messages.length === size };
}

async function postMessage(projectId, user, body) {
  await access.assertProjectAccess(user, projectId);
  return messageModel.create({ projectId, authorId: user.id, body });
}

async function deleteMessage(projectId, messageId, user) {
  await access.assertProjectAccess(user, projectId);
  const message = access.isUuid(messageId) ? await messageModel.findById(messageId) : null;
  if (!message || message.projectId !== projectId || message.deleted) {
    throw new NotFoundError(undefined, 'Message');
  }
  if (message.authorId !== user.id) {
    // Moderation: only the project PM or an admin may remove others' messages.
    try {
      await access.assertCanManageProject(user, projectId);
    } catch {
      throw new ForbiddenError('You can only delete your own messages');
    }
  }
  const { authorId, ...deleted } = await messageModel.softDelete(messageId, user.id);
  return deleted;
}

module.exports = { listMessages, postMessage, deleteMessage, PAGE_SIZE, POLL_OVERLAP_MS };
