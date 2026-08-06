/**
 * Signoff API Routes
 * Base paths: /api/v1/checklists (generation) and /api/v1/signoffs (retrieval/decision)
 * 
 * CRITICAL BR-002 ENFORCEMENT:
 * The decision endpoint (/api/v1/signoffs/:id/decision) is ONLY accessible
 * to business_owner role. There is NO admin override for this endpoint.
 * This is the sole human-approval gate in the system and must not be bypassed.
 */

const express = require('express');
const signoffController = require('../controller/signoffController');
const { authenticate, requireRole } = require('../middleware/auth');
const { geminiEndpointLimiter, signoffDecisionLimiter } = require('../middleware/rateLimiter');
const { validateSignoffDecision } = require('../middleware/signoffValidation');

const router = express.Router();

/**
 * POST /api/v1/checklists/:id/generate-signoff
 * Generate AI sign-off summary for completed checklist
 * Role: pm_ba, admin
 * Rate limit: 10 requests per hour per user (expensive AI operation)
 * 
 * BR-001 is enforced in the service layer (all items complete, no open issues)
 */
router.post(
  '/checklists/:id/generate-signoff',
  authenticate,
  requireRole('pm_ba', 'admin'),
  geminiEndpointLimiter, // Strict rate limit to prevent runaway Gemini API costs
  signoffController.generateSignoff
);

/**
 * GET /api/v1/signoffs/:id
 * Get signoff by ID with related data
 * Role: pm_ba, business_owner, admin
 */
router.get(
  '/signoffs/:id',
  authenticate,
  requireRole('pm_ba', 'business_owner', 'admin'),
  signoffController.getSignoff
);

/**
 * PATCH /api/v1/signoffs/:id/decision
 * Business owner approves or rejects a sign-off
 * Role: business_owner ONLY
 * Rate limit: 10 decisions per hour per user (critical approval gate)
 * 
 * ⚠️ CRITICAL BR-002 ENFORCEMENT ⚠️
 * NO admin override is permitted on this endpoint.
 * This is the ONLY human approval gate in the system.
 * Allowing admin bypass would defeat BR-002's requirement that
 * "the system must not auto-approve" - an admin backdoor would
 * violate that principle in spirit.
 * 
 * If an admin token or pm_ba token attempts this endpoint,
 * they will receive 403 Forbidden.
 */
router.patch(
  '/signoffs/:id/decision',
  authenticate,
  requireRole('business_owner'), // ONLY business_owner - NO other roles
  signoffDecisionLimiter, // Strict rate limit to prevent accidental rapid-fire approvals
  validateSignoffDecision, // Validate decision format and rejection reason requirement
  signoffController.decideSignoff
);

/**
 * GET /api/v1/signoffs
 * Get all signoffs with pagination and filtering
 * Query params: ?page=1&limit=20&status=<status>&checklistId=<uuid>
 * Role: pm_ba, business_owner, admin
 */
router.get(
  '/signoffs',
  authenticate,
  requireRole('pm_ba', 'business_owner', 'admin'),
  signoffController.getAllSignoffs
);

module.exports = router;
