/**
 * Project chat read state (table project_chat_reads) and chat notifications.
 */
const pool = require('../config/db');
const { scopeSqlExpr } = require('../services/projectAccess');

const CHAT_NOTIFICATION_TYPE = 'chat_message';

async function markRead(projectId, userId) {
  await pool.query(
    `INSERT INTO project_chat_reads (project_id, user_id, last_read_at)
     VALUES ($1, $2, CURRENT_TIMESTAMP)
     ON CONFLICT (project_id, user_id) DO UPDATE SET last_read_at = EXCLUDED.last_read_at`,
    [projectId, userId]
  );
  await pool.query(
    `UPDATE notifications SET is_read = true
     WHERE user_id = $1 AND type = $2 AND related_entity_id = $3 AND is_read = false`,
    [userId, CHAT_NOTIFICATION_TYPE, projectId]
  );
}

/**
 * Unread message counts per project for `user` (only projects with unread).
 * Messages by the user themselves and deleted messages don't count.
 * Admins can see every project, so for them only chats they've opened count.
 */
async function unreadCounts(user) {
  const scope = scopeSqlExpr(user, 'p.id', 2);
  const adminFollow = user.role === 'admin' ? 'AND r.user_id IS NOT NULL' : '';
  const { rows } = await pool.query(
    `SELECT p.id AS project_id, count(m.id)::int AS unread
     FROM projects p
     LEFT JOIN project_chat_reads r ON r.project_id = p.id AND r.user_id = $1
     JOIN project_messages m ON m.project_id = p.id
       AND m.deleted_at IS NULL
       AND m.author_id IS DISTINCT FROM $1
       AND m.created_at > COALESCE(r.last_read_at, '-infinity'::timestamptz)
     WHERE ${scope.clause} ${adminFollow}
     GROUP BY p.id`,
    [user.id, ...scope.params]
  );
  return rows.map((r) => ({ projectId: r.project_id, unread: r.unread }));
}

/**
 * Who should hear about a new message: the PM, members, and admins who have
 * opened this chat — minus the author and anyone who read the chat within
 * `activeWindowSec` (they're looking at it right now).
 */
async function notificationRecipients(projectId, authorId, activeWindowSec) {
  const { rows } = await pool.query(
    `WITH audience AS (
       SELECT pm_id AS user_id FROM projects WHERE id = $1
       UNION SELECT user_id FROM project_members WHERE project_id = $1
       UNION SELECT r.user_id FROM project_chat_reads r JOIN users u ON u.id = r.user_id
             WHERE r.project_id = $1 AND u.role = 'admin'
     )
     SELECT a.user_id FROM audience a
     LEFT JOIN project_chat_reads r ON r.project_id = $1 AND r.user_id = a.user_id
     WHERE a.user_id IS NOT NULL
       AND a.user_id IS DISTINCT FROM $2
       AND (r.last_read_at IS NULL OR r.last_read_at < CURRENT_TIMESTAMP - make_interval(secs => $3))`,
    [projectId, authorId, activeWindowSec]
  );
  return rows.map((r) => r.user_id);
}

/**
 * Keep at most one unread chat notification per user per project: refresh it
 * if it exists, otherwise create it.
 */
async function upsertChatNotification({ userId, projectId, title, message }) {
  // Backed by the partial unique index notifications_unread_chat_idx.
  await pool.query(
    `INSERT INTO notifications (user_id, title, message, type, related_entity_type, related_entity_id)
     VALUES ($1, $2, $3, '${CHAT_NOTIFICATION_TYPE}', 'project', $4)
     ON CONFLICT (user_id, related_entity_id) WHERE type = '${CHAT_NOTIFICATION_TYPE}' AND is_read = false
     DO UPDATE SET title = EXCLUDED.title, message = EXCLUDED.message, created_at = CURRENT_TIMESTAMP`,
    [userId, title, message, projectId]
  );
}

module.exports = { CHAT_NOTIFICATION_TYPE, markRead, unreadCounts, notificationRecipients, upsertChatNotification };
