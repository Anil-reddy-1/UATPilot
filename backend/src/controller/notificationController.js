const notificationService = require('../services/notificationService');
const response = require('../utils/response');

async function getMyNotifications(req, res, next) {
  try {
    const { limit = 50, offset = 0 } = req.query;
    const userId = req.user.id;
    const { notifications, unreadCount } = await notificationService.getNotificationsByUser(userId, { limit, offset });

    return response.success(res, {
      data: { notifications, unreadCount },
      message: 'Notifications retrieved successfully',
    });
  } catch (error) {
    return next(error);
  }
}

async function markAsRead(req, res, next) {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    
    const notification = await notificationService.markNotificationAsRead(id, userId);
    
    return response.success(res, {
      data: notification,
      message: 'Notification marked as read',
    });
  } catch (error) {
    return next(error);
  }
}

async function markAllAsRead(req, res, next) {
  try {
    const userId = req.user.id;
    const notifications = await notificationService.markAllNotificationsAsRead(userId);
    
    return response.success(res, {
      data: notifications,
      message: 'All notifications marked as read',
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getMyNotifications,
  markAsRead,
  markAllAsRead,
};
