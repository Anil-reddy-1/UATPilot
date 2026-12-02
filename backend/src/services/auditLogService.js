/**
 * Audit Log Service
 * Business logic for FR-011: Audit Logging consolidation and query
 * 
 * This service provides read-only access to audit logs for admin and business_owner.
 * audit_logs table is append-only - no update or delete operations are permitted.
 */

const auditLogModel = require('../models/auditLogModel');
const { BadRequestError } = require('../utils/error');
const logger = require('../utils/logger');
const projectAccess = require('./projectAccess');

/**
 * Query audit logs with filters and pagination
 * Role: admin, business_owner
 * 
 * FR-011 requires: "approval history, timestamps, checklist completion records,
 * and issue resolution history" - this endpoint provides full auditability
 * 
 * @param {Object} filters
 * @param {string} [filters.entity_type] - Filter by entity type
 * @param {string} [filters.entity_id] - Filter by entity UUID
 * @param {string} [filters.action] - Filter by action name
 * @param {string} [filters.actor_id] - Filter by actor UUID (or 'null' for system)
 * @param {string} [filters.brd_id] - Filter by BRD UUID (joins through checklists/signoffs)
 * @param {string} [filters.start_date] - ISO date string for date range start
 * @param {string} [filters.end_date] - ISO date string for date range end
 * @param {number} [filters.page] - Page number
 * @param {number} [filters.limit] - Items per page
 * @returns {Promise<Object>} Paginated audit logs with actor details
 */
async function queryAuditLogs(filters, user = null) {
  // Validate date range if provided
  if (filters.start_date && filters.end_date) {
    const startDate = new Date(filters.start_date);
    const endDate = new Date(filters.end_date);
    
    if (isNaN(startDate.getTime())) {
      throw new BadRequestError('Invalid start_date format. Use ISO 8601 format.');
    }
    if (isNaN(endDate.getTime())) {
      throw new BadRequestError('Invalid end_date format. Use ISO 8601 format.');
    }
    if (startDate > endDate) {
      throw new BadRequestError('start_date cannot be after end_date');
    }
  }

  logger.debug('Querying audit logs', {
    filters: {
      ...filters,
      // Don't log full metadata to avoid noise
      page: filters.page,
      limit: filters.limit,
    },
  });

  const result = await auditLogModel.findAuditLogs({
    entityType: filters.entity_type,
    entityId: filters.entity_id,
    action: filters.action,
    actorId: filters.actor_id,
    brdId: filters.brd_id,
    q: filters.q,
    startDate: filters.start_date,
    endDate: filters.end_date,
    page: filters.page,
    limit: filters.limit,
    scope: user
      ? (i) => projectAccess.scopeSqlExpr(user, projectAccess.AUDIT_PROJECT_ID_SQL, i)
      : null,
  });

  logger.info('Audit logs queried', {
    total: result.total,
    page: result.page,
    returned: result.logs.length,
  });

  return result;
}

/**
 * Get audit logs for a specific entity
 * Convenience method for entity-specific audit trails
 * 
 * @param {string} entityType - Entity type (e.g., 'signoff', 'checklist')
 * @param {string} entityId - Entity UUID
 * @param {number} [limit=100] - Max number of logs to return
 * @returns {Promise<Array>} Audit logs for the entity
 */
async function getEntityAuditTrail(entityType, entityId, limit = 100, user = null) {
  if (!entityType || !entityId) {
    throw new BadRequestError('entity_type and entity_id are required');
  }
  if (user) await projectAccess.assertEntityAccess(user, entityType, entityId);

  const logs = await auditLogModel.findAuditLogsByEntity(entityType, entityId, limit);

  logger.debug('Entity audit trail retrieved', {
    entityType,
    entityId,
    logCount: logs.length,
  });

  return logs;
}

/**
 * Get available actions for filtering
 * Helps UI build filter dropdowns
 * 
 * @returns {Promise<Array<string>>} Distinct action names
 */
async function getAvailableActions() {
  const pool = require('../config/db');
  
  const query = `
    SELECT DISTINCT action
    FROM audit_logs
    ORDER BY action ASC;
  `;
  
  const result = await pool.query(query);
  return result.rows.map(row => row.action);
}

/**
 * Get available entity types for filtering
 * Helps UI build filter dropdowns
 * 
 * @returns {Promise<Array<string>>} Distinct entity types
 */
async function getAvailableEntityTypes() {
  const pool = require('../config/db');
  
  const query = `
    SELECT DISTINCT entity_type
    FROM audit_logs
    ORDER BY entity_type ASC;
  `;
  
  const result = await pool.query(query);
  return result.rows.map(row => row.entity_type);
}

/**
 * Get available BRDs for filtering
 * Helps UI build BRD filter dropdown
 * 
 * @returns {Promise<Array<Object>>} BRDs with id, title, release_name
 */
async function getAvailableBrds(user = null) {
  const pool = require('../config/db');
  const { clause, params } = user ? projectAccess.scopeSql(user, 'brds', 1) : { clause: 'TRUE', params: [] };

  const query = `
    SELECT id, title, release_name, created_at
    FROM brds
    WHERE ${clause}
    ORDER BY created_at DESC
    LIMIT 100;
  `;

  const result = await pool.query(query, params);
  return result.rows.map(row => ({
    id: row.id,
    title: row.title,
    releaseName: row.release_name,
    createdAt: row.created_at,
  }));
}

module.exports = {
  queryAuditLogs,
  getEntityAuditTrail,
  getAvailableActions,
  getAvailableEntityTypes,
  getAvailableBrds,
};
