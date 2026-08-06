/**
 * BRD API Routes
 * Base path: /api/v1/brds
 */

const express = require('express');
const brdController = require('../controller/brdController');
const checklistController = require('../controller/checklistController');
const { authenticate, requireRole } = require('../middleware/auth');
const { validateUploadBrd, validateQueryBrds } = require('../middleware/brdValidation');
const { upload, handleMulterError } = require('../middleware/upload');
const { geminiEndpointLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

/**
 * POST /api/v1/brds
 * Upload a new BRD file
 * Role: pm_ba, admin
 * Content-Type: multipart/form-data
 * Body: file (required), title (required), release_name (required)
 */
router.post(
  '/',
  authenticate,
  requireRole('pm_ba', 'admin'),
  upload.single('file'),
  handleMulterError,
  validateUploadBrd,
  brdController.uploadBrd
);

/**
 * POST /api/v1/brds/:id/generate-checklist
 * Generate UAT checklist from BRD using Gemini AI
 * Role: pm_ba, admin
 * Rate limit: 10 requests per hour per user (expensive AI operation)
 */
router.post(
  '/:id/generate-checklist',
  authenticate,
  requireRole('pm_ba', 'admin'),
  geminiEndpointLimiter, // Strict rate limit to prevent runaway Gemini API costs
  checklistController.generateChecklist
);

/**
 * GET /api/v1/brds
 * Get paginated list of BRDs
 * Role: pm_ba, business_owner, admin
 * Query params: page, limit, status, release_name
 */
router.get(
  '/',
  authenticate,
  requireRole('pm_ba', 'business_owner', 'admin'),
  validateQueryBrds,
  brdController.getBrds
);

/**
 * GET /api/v1/brds/:id
 * Get single BRD by ID with raw_text
 * Role: pm_ba, business_owner, admin
 */
router.get(
  '/:id',
  authenticate,
  requireRole('pm_ba', 'business_owner', 'admin'),
  brdController.getBrd
);

/**
 * DELETE /api/v1/brds/:id
 * Delete BRD and associated file
 * Role: admin only (sensitive operation)
 */
router.delete(
  '/:id',
  authenticate,
  requireRole('admin'),
  brdController.deleteBrd
);

module.exports = router;
