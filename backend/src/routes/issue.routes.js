/**
 * Issue API Routes
 * Part of FR-006: Issue Reporting and FR-007: Jira Integration
 * Base path: /api/v1
 */

const express = require('express');
const issueController = require('../controller/issueController');
const { authenticate, requireRole } = require('../middleware/auth');
const { issueReportLimiter, geminiEndpointLimiter } = require('../middleware/rateLimiter');
const { validateReportIssue, validateQueryIssues, validateResolveIssue } = require('../middleware/issueValidation');

const router = express.Router();

/**
 * POST /api/v1/checklist-items/:id/issues
 * Report an issue for a checklist item
 * Role: business_user (only for items assigned to them), pm_ba, admin (override)
 * Rate limit: 30 requests per hour per user (prevent spam/abuse)
 * 
 * Body:
 * {
 *   "description": "Issue description (required)",
 *   "severity": "low|medium|high|critical (optional, default: medium)"
 * }
 */
router.post(
  '/checklist-items/:id/issues',
  authenticate,
  requireRole('business_user', 'pm_ba', 'admin'),
  issueReportLimiter, // Moderate rate limit to prevent issue spam (triggers Jira sync)
  validateReportIssue,
  issueController.reportIssue
);

/**
 * GET /api/v1/checklist-items/:id/issues
 * Get all issues for a specific checklist item
 * Role: business_user (only for items assigned to them), pm_ba, business_owner, admin
 */
router.get(
  '/checklist-items/:id/issues',
  authenticate,
  requireRole('business_user', 'pm_ba', 'business_owner', 'admin'),
  issueController.getChecklistItemIssues
);

/**
 * GET /api/v1/issues
 * List all issues with optional filters
 * Role: pm_ba, business_owner, admin
 * 
 * Query params:
 * - status: Filter by issue status (open, assigned, resolved, closed)
 * - severity: Filter by severity (low, medium, high, critical)
 * - checklist_item_id: Filter by checklist item UUID
 */
router.get(
  '/issues',
  authenticate,
  requireRole('pm_ba', 'business_owner', 'admin'),
  validateQueryIssues,
  issueController.listIssues
);

// Enhance issue description with AI
router.post(
  '/issues/enhance',
  authenticate,
  requireRole('business_user', 'pm_ba', 'admin'),
  geminiEndpointLimiter,
  issueController.enhanceIssue
);

/**
 * PATCH /api/v1/issues/:id/status
 * Manually resolve/close an issue with a note (project PM or admin).
 * Unblocks sign-off when Jira is down or not used.
 */
router.patch(
  '/issues/:id/status',
  authenticate,
  requireRole('pm_ba', 'admin'),
  validateResolveIssue,
  issueController.resolveIssueStatus
);

/**
 * GET /api/v1/issues/:id
 * Get a single issue by ID
 * Role: pm_ba, business_owner, business_user (if they reported it), admin
 */
router.get(
  '/issues/:id',
  authenticate,
  requireRole('business_user', 'pm_ba', 'business_owner', 'admin'),
  issueController.getIssue
);

module.exports = router;

// POST /api/v1/issues/:id/retry-jira-sync - Manually retry Jira sync (admin only)
router.post(
  '/issues/:id/retry-jira-sync',
  authenticate,
  requireRole('pm_ba', 'admin'),
  issueController.retryJiraSync
);
