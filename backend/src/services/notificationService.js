const notificationModel = require('../models/notificationModel');
const logger = require('../utils/logger');
const { NotFoundError } = require('../utils/error');

async function createNotification(data) {
  logger.debug('Creating notification', { userId: data.userId, type: data.type });
  return notificationModel.createNotification(data);
}

async function getNotificationsByUser(userId, pagination = {}) {
  const notifications = await notificationModel.getNotificationsByUser(userId, pagination);
  const unreadCount = await notificationModel.getUnreadNotificationCount(userId);
  return {
    notifications,
    unreadCount,
  };
}

async function markNotificationAsRead(id, userId) {
  const notification = await notificationModel.markNotificationAsRead(id, userId);
  if (!notification) {
    throw new NotFoundError('Notification not found or access denied');
  }
  return notification;
}

async function markAllNotificationsAsRead(userId) {
  return notificationModel.markAllNotificationsAsRead(userId);
}

module.exports = {
  createNotification,
  getNotificationsByUser,
  markNotificationAsRead,
  markAllNotificationsAsRead,
};
