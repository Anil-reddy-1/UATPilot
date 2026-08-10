/**
 * Audit Log API Routes
 * Base path: /api/v1/audit-logs
 * 
 * FR-011: Audit Logging consolidation and query
 * 
 * CRITICAL: Audit logs are READ-ONLY (append-only table)
 * No POST, PUT, PATCH, or DELETE routes are provided for audit logs
 * Roles: admin, business_owner (business_owner needs audit access per PRD)
 */

const express = require('express');
const auditLogController = require('../controller/auditLogController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

/**
 * GET /api/v1/audit-logs
 * Query audit logs with filters and pagination
 * Role: admin, business_owner
 * 
 * Query params: entity_type, entity_id, action, actor_id, start_date, end_date, page, limit
 */
router.get(
  '/',
  authenticate,
  requireRole('admin', 'business_owner'),
  auditLogController.getAuditLogs
);

/**
 * GET /api/v1/audit-logs/entity/:entity_type/:entity_id
 * Get audit trail for specific entity
 * Role: admin, business_owner
 */
router.get(
  '/entity/:entity_type/:entity_id',
  authenticate,
  requireRole('admin', 'business_owner'),
  auditLogController.getEntityAuditTrail
);

/**
 * GET /api/v1/audit-logs/filters/actions
 * Get available action names for filtering
 * Role: admin, business_owner
 */
router.get(
  '/filters/actions',
  authenticate,
  requireRole('admin', 'business_owner'),
  auditLogController.getAvailableActions
);

/**
 * GET /api/v1/audit-logs/filters/entity-types
 * Get available entity types for filtering
 * Role: admin, business_owner
 */
router.get(
  '/filters/entity-types',
  authenticate,
  requireRole('admin', 'business_owner'),
  auditLogController.getAvailableEntityTypes
);

/**
 * GET /api/v1/audit-logs/filters/brds
 * Get available BRDs for filtering
 * Role: admin, business_owner
 */
router.get(
  '/filters/brds',
  authenticate,
  requireRole('admin', 'business_owner'),
  auditLogController.getAvailableBrds
);

module.exports = router;
