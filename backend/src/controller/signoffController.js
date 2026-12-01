/**
 * Signoff HTTP Controller Handlers
 * Receives Express requests, calls signoff service, and formats responses
 * Part of FR-009 and FR-010 implementation
 */

const signoffService = require('../services/signoffService');
const access = require('../services/projectAccess');
const response = require('../utils/response');

/**
 * POST /api/v1/checklists/:id/generate-signoff
 * Generate AI sign-off summary for a completed checklist
 * Role: pm_ba, admin
 * 
 * BR-001 enforcement happens in the service layer BEFORE Gemini API call
 */
async function generateSignoff(req, res, next) {
  try {
    const { id: checklistId } = req.params;
    const actorId = req.user.id;
    await access.assertAccessVia('projectIdForChecklist', checklistId, req.user, { manage: true });

    const signoff = await signoffService.generateSignoffSummary(checklistId, actorId);

    return response.created(res, {
      data: signoff,
      message: 'Sign-off generated successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/signoffs/:id
 * Get signoff by ID with related data
 * Role: pm_ba, business_owner, admin
 */
async function getSignoff(req, res, next) {
  try {
    const { id } = req.params;

    await access.assertAccessVia('projectIdForSignoff', id, req.user);
    const signoff = await signoffService.getSignoffById(id);

    return response.success(res, {
      data: signoff,
      message: 'Signoff retrieved successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/v1/signoffs/:id/decision
 * Business owner approves or rejects a sign-off
 * Role: business_owner ONLY (no admin override - BR-002)
 * 
 * This is the ONLY human approval gate in the system per BR-002.
 * No other role may bypass this requirement.
 */
async function decideSignoff(req, res, next) {
  try {
    const { id: signoffId } = req.params;
    const { decision, rejection_reason } = req.body;
    const deciderId = req.user.id;
    await access.assertAccessVia('projectIdForSignoff', req.params.id, req.user);
    const deciderRole = req.user.role;

    // Validate request body
    if (!decision) {
      return response.error(res, {
        message: 'decision is required (must be "approved" or "rejected")',
        statusCode: 400,
      });
    }

    const updatedSignoff = await signoffService.approveOrRejectSignoff(
      signoffId,
      {
        decision,
        rejectionReason: rejection_reason,
      },
      deciderId,
      deciderRole
    );

    return response.success(res, {
      data: updatedSignoff,
      message: `Sign-off ${decision} successfully`,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/signoffs
 * Get all signoffs with pagination and filtering
 * Query params: page, limit, status, checklistId
 * Role: pm_ba, business_owner, admin
 */
async function getAllSignoffs(req, res, next) {
  try {
    const { page = 1, limit = 20, status, checklistId, project_id: projectId } = req.query;

    const filters = {};
    if (projectId) filters.projectId = projectId;
    if (status) filters.status = status;
    if (checklistId) filters.checklistId = checklistId;

    const result = await signoffService.getAllSignoffs({
      page: parseInt(page),
      limit: parseInt(limit),
      filters,
      user: req.user,
    });

    return response.paginated(res, {
      data: result.signoffs,
      page: result.pagination.currentPage,
      limit: result.pagination.limit,
      total: result.pagination.totalCount,
      message: 'Signoffs retrieved successfully',
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  generateSignoff,
  getSignoff,
  decideSignoff,
  getAllSignoffs,
};
