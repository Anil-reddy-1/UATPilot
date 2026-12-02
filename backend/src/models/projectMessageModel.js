/**
 * Project chat messages (table project_messages).
 */
const pool = require('../config/db');

const SELECT = `
  SELECT m.id, m.project_id, m.author_id, m.body, m.created_at, m.updated_at, m.deleted_at,
         u.display_name AS author_name, u.email AS author_email, u.role AS author_role
  FROM project_messages m
  LEFT JOIN users u ON u.id = m.author_id`;

function mapRow(row) {
  if (!row) return null;
  const deleted = Boolean(row.deleted_at);
  return {
    id: row.id,
    projectId: row.project_id,
    body: deleted ? null : row.body,
    deleted,
    author: row.author_id
      ? { id: row.author_id, displayName: row.author_name, email: row.author_email, role: row.author_role }
      : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Newest `limit` live messages, optionally older than message `beforeId`.
 * Returned oldest-first so the client can append in order.
 */
async function listRecent(projectId, { limit, beforeId = null }) {
  const params = [projectId, limit];
  let cursor = '';
  if (beforeId) {
    params.push(beforeId);
    cursor = `AND (m.created_at, m.id) < (SELECT created_at, id FROM project_messages WHERE id = $3 AND project_id = $1)`;
  }
  const { rows } = await pool.query(
    `${SELECT}
     WHERE m.project_id = $1 AND m.deleted_at IS NULL ${cursor}
     ORDER BY m.created_at DESC, m.id DESC
     LIMIT $2`,
    params
  );
  return rows.reverse().map(mapRow);
}

/**
 * Everything created, or deleted, since `since` (inclusive of a small overlap
 * the caller applies). Includes deleted rows so clients can drop them.
 */
async function listChangedSince(projectId, since, limit) {
  const { rows } = await pool.query(
    `${SELECT}
     WHERE m.project_id = $1 AND m.updated_at > $2
     ORDER BY m.created_at ASC, m.id ASC
     LIMIT $3`,
    [projectId, since, limit]
  );
  return rows.map(mapRow);
}

async function findById(id) {
  const { rows } = await pool.query(`${SELECT} WHERE m.id = $1`, [id]);
  return rows[0] ? { ...mapRow(rows[0]), authorId: rows[0].author_id } : null;
}

async function create({ projectId, authorId, body }) {
  const { rows } = await pool.query(
    `INSERT INTO project_messages (project_id, author_id, body) VALUES ($1, $2, $3) RETURNING id`,
    [projectId, authorId, body]
  );
  return findById(rows[0].id);
}

async function softDelete(id, deletedBy) {
  await pool.query(
    `UPDATE project_messages
     SET deleted_at = CURRENT_TIMESTAMP, deleted_by = $2, body = NULL, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND deleted_at IS NULL`,
    [id, deletedBy]
  );
  return findById(id);
}

async function now() {
  const { rows } = await pool.query('SELECT CURRENT_TIMESTAMP AS now');
  return rows[0].now;
}

module.exports = { listRecent, listChangedSince, findById, create, softDelete, now };
