/**
 * Audit Log Data Access Layer (DAL)
 * Immutable append-only event log for significant system actions
 */

const pool = require('../config/db');

/**
 * Map audit log row to JavaScript object
 */
function mapAuditLogRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    actorId: row.actor_id,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    metadata: row.metadata,
    createdAt: row.created_at,
  };
}

/**
 * Create an audit log entry
 * @param {Object} params
 * @param {string|null} params.actorId - User ID (null for system/AI actions)
 * @param {string} params.action - Action performed (e.g., 'checklist.generated')
 * @param {string} params.entityType - Entity type (e.g., 'checklist')
 * @param {string} params.entityId - Entity UUID
 * @param {Object} [params.metadata] - Additional context (JSON)
 */
async function createAuditLog({ actorId, action, entityType, entityId, metadata = {} }) {
  const query = `
    INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING *;
  `;
  const values = [actorId, action, entityType, entityId, JSON.stringify(metadata)];
  const result = await pool.query(query, values);
  return mapAuditLogRow(result.rows[0]);
}

/**
 * Find audit logs by entity
 */
async function findAuditLogsByEntity(entityType, entityId, limit = 100) {
  const query = `
    SELECT * FROM audit_logs
    WHERE entity_type = $1 AND entity_id = $2
    ORDER BY created_at DESC
    LIMIT $3;
  `;
  const result = await pool.query(query, [entityType, entityId, limit]);
  return result.rows.map(mapAuditLogRow);
}

/**
 * Find audit logs by actor
 */
async function findAuditLogsByActor(actorId, limit = 100) {
  const query = `
    SELECT * FROM audit_logs
    WHERE actor_id = $1
    ORDER BY created_at DESC
    LIMIT $2;
  `;
  const result = await pool.query(query, [actorId, limit]);
  return result.rows.map(mapAuditLogRow);
}

module.exports = {
  createAuditLog,
  findAuditLogsByEntity,
  findAuditLogsByActor,
};
