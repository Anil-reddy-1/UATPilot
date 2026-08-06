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

/**
 * Query audit logs with filters and pagination (FR-011)
 * For admin and business_owner audit trail viewing
 * 
 * @param {Object} filters
 * @param {string} [filters.entityType] - Filter by entity_type
 * @param {string} [filters.entityId] - Filter by entity_id
 * @param {string} [filters.action] - Filter by action
 * @param {string} [filters.actorId] - Filter by actor_id
 * @param {string} [filters.startDate] - Filter by created_at >= startDate
 * @param {string} [filters.endDate] - Filter by created_at <= endDate
 * @param {number} [filters.page=1] - Page number
 * @param {number} [filters.limit=50] - Items per page
 * @returns {Promise<{logs: Array, total: number, page: number, limit: number}>}
 */
async function findAuditLogs(filters = {}) {
  const {
    entityType,
    entityId,
    action,
    actorId,
    startDate,
    endDate,
    page = 1,
    limit = 50,
  } = filters;

  // Validate pagination params
  const parsedPage = Math.max(1, parseInt(page, 10) || 1);
  const parsedLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
  const offset = (parsedPage - 1) * parsedLimit;

  // Build WHERE clauses dynamically
  const whereClauses = [];
  const queryParams = [];
  let paramIndex = 1;

  if (entityType) {
    whereClauses.push(`entity_type = $${paramIndex}`);
    queryParams.push(entityType);
    paramIndex++;
  }

  if (entityId) {
    whereClauses.push(`entity_id = $${paramIndex}`);
    queryParams.push(entityId);
    paramIndex++;
  }

  if (action) {
    whereClauses.push(`action = $${paramIndex}`);
    queryParams.push(action);
    paramIndex++;
  }

  if (actorId !== undefined) {
    // Support null actor_id (system actions)
    if (actorId === null || actorId === 'null') {
      whereClauses.push(`actor_id IS NULL`);
    } else {
      whereClauses.push(`actor_id = $${paramIndex}`);
      queryParams.push(actorId);
      paramIndex++;
    }
  }

  if (startDate) {
    whereClauses.push(`created_at >= $${paramIndex}`);
    queryParams.push(startDate);
    paramIndex++;
  }

  if (endDate) {
    whereClauses.push(`created_at <= $${paramIndex}`);
    queryParams.push(endDate);
    paramIndex++;
  }

  const whereClause = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  // Count query
  const countQuery = `
    SELECT COUNT(*) as total
    FROM audit_logs
    ${whereClause};
  `;
  const countResult = await pool.query(countQuery, queryParams);
  const total = parseInt(countResult.rows[0].total, 10);

  // Data query with pagination and actor details
  const dataQuery = `
    SELECT 
      audit_logs.*,
      users.email as actor_email,
      users.display_name as actor_name,
      users.role as actor_role
    FROM audit_logs
    LEFT JOIN users ON audit_logs.actor_id = users.id
    ${whereClause}
    ORDER BY audit_logs.created_at DESC
    LIMIT $${paramIndex} OFFSET $${paramIndex + 1};
  `;
  queryParams.push(parsedLimit, offset);
  
  const dataResult = await pool.query(dataQuery, queryParams);
  
  const logs = dataResult.rows.map(row => ({
    ...mapAuditLogRow(row),
    actor: row.actor_email ? {
      id: row.actor_id,
      email: row.actor_email,
      displayName: row.actor_name,
      role: row.actor_role,
    } : null,
  }));

  return {
    logs,
    total,
    page: parsedPage,
    limit: parsedLimit,
  };
}

module.exports = {
  createAuditLog,
  findAuditLogsByEntity,
  findAuditLogsByActor,
  findAuditLogs,
};
