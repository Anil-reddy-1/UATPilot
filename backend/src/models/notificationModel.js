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
    recipientEmail: row.recipient_email || null,
    subject: row.subject || null,
    templateId: row.template_id || null,
    templateParams: row.template_params || null,
    scheduledAt: row.scheduled_at || null,
    sentAt: row.sent_at || null,
    brevoMessageId: row.brevo_message_id || null,
    deliveryStatus: row.delivery_status || 'in_app_only',
    retryCount: row.retry_count ?? 0,
    errorDetails: row.error_details || null,
    idempotencyKey: row.idempotency_key || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Create a notification record.
 * When idempotencyKey is provided and already exists, returns the existing row
 * without creating a duplicate (race-safe via ON CONFLICT).
 */
async function createNotification({
  userId,
  title,
  message,
  type,
  relatedEntityType = null,
  relatedEntityId = null,
  recipientEmail = null,
  subject = null,
  templateId = null,
  templateParams = null,
  scheduledAt = null,
  sentAt = null,
  brevoMessageId = null,
  deliveryStatus = 'in_app_only',
  retryCount = 0,
  errorDetails = null,
  idempotencyKey = null,
}) {
  const paramsJson = templateParams ? JSON.stringify(templateParams) : null;

  if (idempotencyKey) {
    const query = `
      INSERT INTO notifications (
        user_id, title, message, type, related_entity_type, related_entity_id,
        recipient_email, subject, template_id, template_params, scheduled_at,
        sent_at, brevo_message_id, delivery_status, retry_count, error_details,
        idempotency_key
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12, $13, $14, $15, $16, $17)
      ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL
      DO NOTHING
      RETURNING *;
    `;
    const values = [
      userId,
      title,
      message,
      type,
      relatedEntityType,
      relatedEntityId,
      recipientEmail,
      subject,
      templateId ? String(templateId) : null,
      paramsJson,
      scheduledAt,
      sentAt,
      brevoMessageId,
      deliveryStatus,
      retryCount,
      errorDetails,
      idempotencyKey,
    ];
    const result = await pool.query(query, values);
    if (result.rows.length > 0) {
      return { notification: mapNotificationRow(result.rows[0]), created: true };
    }
    const existing = await findNotificationByIdempotencyKey(idempotencyKey);
    return { notification: existing, created: false };
  }

  const query = `
    INSERT INTO notifications (
      user_id, title, message, type, related_entity_type, related_entity_id,
      recipient_email, subject, template_id, template_params, scheduled_at,
      sent_at, brevo_message_id, delivery_status, retry_count, error_details
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12, $13, $14, $15, $16)
    RETURNING *;
  `;
  const values = [
    userId,
    title,
    message,
    type,
    relatedEntityType,
    relatedEntityId,
    recipientEmail,
    subject,
    templateId ? String(templateId) : null,
    paramsJson,
    scheduledAt,
    sentAt,
    brevoMessageId,
    deliveryStatus,
    retryCount,
    errorDetails,
  ];
  const result = await pool.query(query, values);
  return mapNotificationRow(result.rows[0]);
}

async function findNotificationById(id) {
  const result = await pool.query('SELECT * FROM notifications WHERE id = $1;', [id]);
  return mapNotificationRow(result.rows[0]);
}

async function findNotificationByIdempotencyKey(idempotencyKey) {
  if (!idempotencyKey) return null;
  const result = await pool.query(
    'SELECT * FROM notifications WHERE idempotency_key = $1 LIMIT 1;',
    [idempotencyKey]
  );
  return mapNotificationRow(result.rows[0]);
}

async function updateNotificationDelivery(
  id,
  {
    deliveryStatus,
    brevoMessageId,
    sentAt,
    retryCount,
    errorDetails,
  }
) {
  const setClauses = [];
  const params = [];

  if (deliveryStatus !== undefined) {
    params.push(deliveryStatus);
    setClauses.push(`delivery_status = $${params.length}`);
  }
  if (brevoMessageId !== undefined) {
    params.push(brevoMessageId);
    setClauses.push(`brevo_message_id = $${params.length}`);
  }
  if (sentAt !== undefined) {
    params.push(sentAt);
    setClauses.push(`sent_at = $${params.length}`);
  }
  if (retryCount !== undefined) {
    params.push(retryCount);
    setClauses.push(`retry_count = $${params.length}`);
  }
  if (errorDetails !== undefined) {
    params.push(errorDetails);
    setClauses.push(`error_details = $${params.length}`);
  }

  if (setClauses.length === 0) {
    return findNotificationById(id);
  }

  params.push(id);
  const query = `
    UPDATE notifications
    SET ${setClauses.join(', ')}
    WHERE id = $${params.length}
    RETURNING *;
  `;
  const result = await pool.query(query, params);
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
  findNotificationById,
  findNotificationByIdempotencyKey,
  updateNotificationDelivery,
  getNotificationsByUser,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
};
