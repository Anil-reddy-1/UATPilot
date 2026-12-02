/**
 * Checklist API Routes
 * Base paths: /api/v1/brds (generation) and /api/v1/checklists (retrieval/management)
 */

const express = require('express');
const checklistController = require('../controller/checklistController');
const { authenticate, requireRole } = require('../middleware/auth');
const { imageUpload, handleMulterError } = require('../middleware/upload');
const projectAccess = require('../services/projectAccess');

// Check project access before accepting a file, so outsiders never get one stored.
const requireItemAccess = (req, res, next) =>
  projectAccess.assertAccessVia('projectIdForItem', req.params.id, req.user).then(() => next(), next);
const {
  validateUpdateChecklist,
  validateUpdateChecklistItem,
  validateAssignChecklistItem,
  validateUpdateChecklistItemStatus,
  validateCreateChecklistItem,
} = require('../middleware/checklistValidation');

const router = express.Router();

/**
 * POST /api/v1/brds/:id/generate-checklist
 * Generate UAT checklist from BRD using Gemini AI
 * Role: pm_ba, admin
 */
router.post(
  '/:id/generate-checklist',
  authenticate,
  requireRole('pm_ba', 'admin'),
  checklistController.generateChecklist
);

/**
 * GET /api/v1/checklists/:id
 * Get checklist with items
 * Role: pm_ba, business_owner, business_user
 * Note: business_user only sees items assigned to them (filtered in service layer)
 */
router.get(
  '/checklists/:id',
  authenticate,
  requireRole('pm_ba', 'business_owner', 'business_user', 'admin'),
  checklistController.getChecklist
);

/**
 * PATCH /api/v1/checklists/:id
 * Update checklist status (draft -> active)
 * Role: pm_ba, admin
 */
router.patch(
  '/checklists/:id',
  authenticate,
  requireRole('pm_ba', 'admin'),
  validateUpdateChecklist,
  checklistController.updateChecklist
);

/**
 * POST /api/v1/checklists/:id/items
 * Add a checklist item (project PM or admin)
 */
router.post(
  '/checklists/:id/items',
  authenticate,
  requireRole('pm_ba', 'admin'),
  validateCreateChecklistItem,
  checklistController.addChecklistItem
);

/**
 * PATCH /api/v1/checklist-items/:id
 * Edit item content (description, BRD reference, due date, group)
 * Role: pm_ba, admin — testers update status via /status
 */
router.patch(
  '/checklist-items/:id',
  authenticate,
  requireRole('pm_ba', 'admin'),
  validateUpdateChecklistItem,
  checklistController.updateChecklistItem
);

/**
 * DELETE /api/v1/checklist-items/:id
 * Delete checklist item
 * Role: pm_ba, admin
 */
router.delete(
  '/checklist-items/:id',
  authenticate,
  requireRole('pm_ba', 'admin'),
  checklistController.deleteChecklistItem
);

/**
 * PATCH /api/v1/checklist-items/:id/assign
 * Assign checklist item to a business_user
 * Role: pm_ba, admin
 */
router.patch(
  '/checklist-items/:id/assign',
  authenticate,
  requireRole('pm_ba', 'admin'),
  validateAssignChecklistItem,
  checklistController.assignChecklistItem
);

/**
 * PATCH /api/v1/checklist-items/:id/status
 * Update checklist item status with state validation
 * Role: business_user (own items only), pm_ba, admin (override)
 */
router.patch(
  '/checklist-items/:id/status',
  authenticate,
  requireRole('business_user', 'pm_ba', 'admin'),
  validateUpdateChecklistItemStatus,
  checklistController.updateChecklistItemStatus
);

/**
 * POST /api/v1/checklist-items/:id/evidence
 * Attach a screenshot (PNG/JPG/WebP/GIF, up to 5MB) as test evidence.
 * Role: business_user (own items only), pm_ba, admin
 */
router.post(
  '/checklist-items/:id/evidence',
  authenticate,
  requireRole('business_user', 'pm_ba', 'admin'),
  requireItemAccess,
  imageUpload.single('file'),
  handleMulterError,
  checklistController.uploadChecklistItemEvidence
);

/**
 * GET /api/v1/checklist-items/:id/evidence
 * View a test's screenshot. Any member of the project.
 */
router.get(
  '/checklist-items/:id/evidence',
  authenticate,
  checklistController.getChecklistItemEvidence
);

/**
 * GET /api/v1/checklists/:id/progress
 * Get checklist progress statistics
 * Role: pm_ba, business_owner, admin
 */
router.get(
  '/checklists/:id/progress',
  authenticate,
  requireRole('pm_ba', 'business_owner', 'admin'),
  checklistController.getChecklistProgress
);

/**
 * GET /api/v1/my-items
 * Get all checklist items assigned to current user
 * Query params: ?status=<status>&checklistId=<uuid>
 * Role: business_user
 */
router.get(
  '/my-items',
  authenticate,
  requireRole('business_user', 'admin'),
  checklistController.getMyItems
);

/**
 * GET /api/v1/checklists
 * Get all checklists with pagination and filtering
 * Query params: ?page=1&limit=20&status=<status>&release_name=<name>
 * Role: pm_ba, business_owner, admin
 */
router.get(
  '/checklists',
  authenticate,
  requireRole('pm_ba', 'business_owner', 'admin'),
  checklistController.getAllChecklists
);

module.exports = router;
