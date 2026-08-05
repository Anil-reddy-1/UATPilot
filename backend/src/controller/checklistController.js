/**
 * Checklist HTTP Controller Handlers
 * Receives Express requests, calls checklist service, and formats responses
 */

const checklistService = require('../services/checklistService');
const response = require('../utils/response');

/**
 * POST /api/v1/brds/:id/generate-checklist
 * Generate UAT checklist from BRD using Gemini AI
 */
async function generateChecklist(req, res, next) {
  try {
    const { id: brdId } = req.params;
    const generatedBy = req.user.id; // User who triggered generation

    const result = await checklistService.generateChecklistFromBrd(brdId, generatedBy);

    return response.created(res, {
      data: result,
      message: 'Checklist generated successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/checklists/:id
 * Get checklist with all items
 * Items filtered by assigned_to for business_user role
 */
async function getChecklist(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;

    const result = await checklistService.getChecklistWithItems(id, user);

    return response.success(res, {
      data: result,
      message: 'Checklist retrieved successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/v1/checklists/:id
 * Update checklist status (e.g., draft -> active)
 */
async function updateChecklist(req, res, next) {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const actorId = req.user.id;

    const updatedChecklist = await checklistService.updateChecklistStatus(id, status, actorId);

    return response.success(res, {
      data: updatedChecklist,
      message: 'Checklist updated successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/v1/checklist-items/:id
 * Update checklist item (description, source_reference, etc.)
 */
async function updateChecklistItem(req, res, next) {
  try {
    const { id } = req.params;
    const updateFields = req.body;
    const actorId = req.user.id;

    const updatedItem = await checklistService.updateChecklistItem(id, updateFields, actorId);

    return response.success(res, {
      data: updatedItem,
      message: 'Checklist item updated successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/v1/checklist-items/:id
 * Delete checklist item
 */
async function deleteChecklistItem(req, res, next) {
  try {
    const { id } = req.params;
    const actorId = req.user.id;

    await checklistService.deleteChecklistItem(id, actorId);

    return response.success(res, {
      data: null,
      message: 'Checklist item deleted successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/v1/checklist-items/:id/assign
 * Assign a checklist item to a business_user
 * Role: pm_ba, admin
 */
async function assignChecklistItem(req, res, next) {
  try {
    const { id } = req.params;
    const { assigned_to } = req.body;
    const actorId = req.user.id;

    if (!assigned_to) {
      return response.error(res, {
        message: 'assigned_to is required',
        statusCode: 400,
      });
    }

    const updatedItem = await checklistService.assignChecklistItem(id, assigned_to, actorId);

    return response.success(res, {
      data: updatedItem,
      message: 'Checklist item assigned successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/v1/checklist-items/:id/status
 * Update checklist item status with state validation
 * Role: business_user (own items only), pm_ba, admin (override)
 */
async function updateChecklistItemStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status, comment, evidence_url } = req.body;
    const user = req.user;

    if (!status) {
      return response.error(res, {
        message: 'status is required',
        statusCode: 400,
      });
    }

    const updatedItem = await checklistService.updateChecklistItemStatus(
      id,
      { status, comment, evidence_url },
      user
    );

    return response.success(res, {
      data: updatedItem,
      message: 'Checklist item status updated successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/checklists/:id/progress
 * Get checklist progress statistics
 * Role: pm_ba, business_owner, admin
 */
async function getChecklistProgress(req, res, next) {
  try {
    const { id } = req.params;

    const progressData = await checklistService.getChecklistProgress(id);

    return response.success(res, {
      data: progressData,
      message: 'Checklist progress retrieved successfully',
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  generateChecklist,
  getChecklist,
  updateChecklist,
  updateChecklistItem,
  deleteChecklistItem,
  assignChecklistItem,
  updateChecklistItemStatus,
  getChecklistProgress,
};
