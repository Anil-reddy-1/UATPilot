const pool = require('../config/db');

function mapNotificationRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    message: row.message,
    type: row.type,
    relatedEntityType: row.related_entity_type,
    relatedEntityId: row.related_entity_id,
    isRead: row.is_read,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function createNotification({ userId, title, message, type, relatedEntityType, relatedEntityId }) {
  const query = `
    INSERT INTO notifications (user_id, title, message, type, related_entity_type, related_entity_id)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING *;
  `;
  const values = [userId, title, message, type, relatedEntityType || null, relatedEntityId || null];
  const result = await pool.query(query, values);
  return mapNotificationRow(result.rows[0]);
}

async function getNotificationsByUser(userId, { limit = 50, offset = 0 } = {}) {
  const query = `
    SELECT * FROM notifications
    WHERE user_id = $1
    ORDER BY created_at DESC
    LIMIT $2 OFFSET $3;
  `;
  const result = await pool.query(query, [userId, limit, offset]);
  return result.rows.map(mapNotificationRow);
}

async function getUnreadNotificationCount(userId) {
  const query = `
    SELECT COUNT(*) as count
    FROM notifications
    WHERE user_id = $1 AND is_read = false;
  `;
  const result = await pool.query(query, [userId]);
  return parseInt(result.rows[0].count, 10);
}

async function markNotificationAsRead(id, userId) {
  const query = `
    UPDATE notifications
    SET is_read = true
    WHERE id = $1 AND user_id = $2
    RETURNING *;
  `;
  const result = await pool.query(query, [id, userId]);
  return mapNotificationRow(result.rows[0]);
}

async function markAllNotificationsAsRead(userId) {
  const query = `
    UPDATE notifications
    SET is_read = true
    WHERE user_id = $1 AND is_read = false
    RETURNING *;
  `;
  const result = await pool.query(query, [userId]);
  return result.rows.map(mapNotificationRow);
}

module.exports = {
  createNotification,
  getNotificationsByUser,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
};
