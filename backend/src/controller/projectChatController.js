/**
 * Project chat controller
 */
const chatService = require('../services/projectChatService');
const response = require('../utils/response');

const handle = (fn) => async (req, res, next) => {
  try {
    return await fn(req, res);
  } catch (err) {
    return next(err);
  }
};

const publicMessage = ({ authorId, ...m }) => m;

module.exports = {
  listMessages: handle(async (req, res) => {
    const { before, after, limit } = req.query;
    return response.success(res, { data: await chatService.listMessages(req.params.id, req.user, { before, after, limit }) });
  }),
  postMessage: handle(async (req, res) =>
    response.created(res, { data: publicMessage(await chatService.postMessage(req.params.id, req.user, req.body.body)) })
  ),
  markRead: handle(async (req, res) =>
    response.success(res, { data: await chatService.markRead(req.params.id, req.user) })
  ),
  unreadCounts: handle(async (req, res) =>
    response.success(res, { data: await chatService.unreadCounts(req.user) })
  ),
  deleteMessage: handle(async (req, res) =>
    response.success(res, { data: await chatService.deleteMessage(req.params.id, req.params.messageId, req.user) })
  ),
};
