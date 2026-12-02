/**
 * Audit Log HTTP Controller
 * Handles FR-011: Audit Logging query endpoints
 * Role: admin, business_owner (business_owner needs audit access per PRD)
 */

const auditLogService = require('../services/auditLogService');
const response = require('../utils/response');

/**
 * GET /api/v1/audit-logs
 * Query audit logs with filters and pagination
 * Role: admin, business_owner
 * 
 * Query Parameters:
 * - entity_type: Filter by entity type
 * - entity_id: Filter by entity UUID
 * - action: Filter by action name
 * - actor_id: Filter by actor UUID (use 'null' for system actions)
 * - brd_id: Filter by BRD UUID (shows all audit logs related to that BRD)
 * - q: Free-text search (actor, action, entity, project, release, metadata)
 * - start_date: ISO date string for range start
 * - end_date: ISO date string for range end
 * - page: Page number (default: 1)
 * - limit: Items per page (default: 50, max: 100)
 */
async function getAuditLogs(req, res, next) {
  try {
    const filters = {
      entity_type: req.query.entity_type,
      entity_id: req.query.entity_id,
      action: req.query.action,
      actor_id: req.query.actor_id,
      brd_id: req.query.brd_id,
      q: req.query.q,
      start_date: req.query.start_date,
      end_date: req.query.end_date,
      page: req.query.page,
      limit: req.query.limit,
    };

    const result = await auditLogService.queryAuditLogs(filters, req.user);

    return response.paginated(res, {
      data: result.logs,
      page: result.page,
      limit: result.limit,
      total: result.total,
      message: 'Audit logs retrieved successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/audit-logs/entity/:entity_type/:entity_id
 * Get audit trail for a specific entity
 * Role: admin, business_owner
 */
async function getEntityAuditTrail(req, res, next) {
  try {
    const { entity_type, entity_id } = req.params;
    const limit = req.query.limit ? parseInt(req.query.limit, 10) : 100;

    const logs = await auditLogService.getEntityAuditTrail(entity_type, entity_id, limit, req.user);

    return response.success(res, {
      data: logs,
      message: 'Entity audit trail retrieved successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/audit-logs/filters/actions
 * Get available action names for filtering
 * Role: admin, business_owner
 */
async function getAvailableActions(req, res, next) {
  try {
    const actions = await auditLogService.getAvailableActions();

    return response.success(res, {
      data: actions,
      message: 'Available actions retrieved successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/audit-logs/filters/entity-types
 * Get available entity types for filtering
 * Role: admin, business_owner
 */
async function getAvailableEntityTypes(req, res, next) {
  try {
    const entityTypes = await auditLogService.getAvailableEntityTypes();

    return response.success(res, {
      data: entityTypes,
      message: 'Available entity types retrieved successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/audit-logs/filters/brds
 * Get available BRDs for filtering
 * Role: admin, business_owner
 */
async function getAvailableBrds(req, res, next) {
  try {
    const brds = await auditLogService.getAvailableBrds(req.user);

    return response.success(res, {
      data: brds,
      message: 'Available BRDs retrieved successfully',
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getAuditLogs,
  getEntityAuditTrail,
  getAvailableActions,
  getAvailableEntityTypes,
  getAvailableBrds,
};
