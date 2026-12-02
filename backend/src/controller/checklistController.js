/**
 * Checklist HTTP Controller Handlers
 * Receives Express requests, calls checklist service, and formats responses
 */

const checklistService = require("../services/checklistService");
const access = require("../services/projectAccess");
const response = require("../utils/response");

/**
 * POST /api/v1/brds/:id/generate-checklist
 * Generate UAT checklist from BRD using Gemini AI
 */
async function generateChecklist(req, res, next) {
  try {
    const { id: brdId } = req.params;
    const generatedBy = req.user.id; // User who triggered generation
    await require('../services/projectAccess').assertAccessVia('projectIdForBrd', brdId, req.user, { manage: true });

    const result = await checklistService.generateChecklistFromBrd(
      brdId,
      generatedBy,
    );

    return response.created(res, {
      data: result,
      message: "Checklist generated successfully",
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

    const projectId = await access.assertAccessVia("projectIdForChecklist", id, user);
    const result = { ...(await checklistService.getChecklistWithItems(id, user)), projectId };

    return response.success(res, {
      data: result,
      message: "Checklist retrieved successfully",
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
    const updateFields = req.body;
    const actorId = req.user.id;
    await access.assertAccessVia("projectIdForChecklist", id, req.user, { manage: true });

    const updatedChecklist = await checklistService.updateChecklist(
      id,
      updateFields,
      actorId,
    );

    return response.success(res, {
      data: updatedChecklist,
      message: "Checklist updated successfully",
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
    await access.assertAccessVia("projectIdForItem", id, req.user, { manage: true });

    const { item: updatedItem } = await checklistService.updateChecklistItem(
      id,
      updateFields,
      req.user,
    );

    return response.success(res, {
      data: updatedItem,
      message: "Checklist item updated successfully",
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
    await access.assertAccessVia("projectIdForItem", id, req.user, { manage: true });

    await checklistService.deleteChecklistItem(id, req.user);

    return response.success(res, {
      data: null,
      message: "Checklist item deleted successfully",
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
    await access.assertAccessVia("projectIdForItem", id, req.user, { manage: true });

    if (!assigned_to) {
      return response.error(res, {
        message: "assigned_to is required",
        statusCode: 400,
      });
    }

    const updatedItem = await checklistService.assignChecklistItem(id, assigned_to, req.user);

    return response.success(res, {
      data: updatedItem,
      message: "Checklist item assigned successfully",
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
    await access.assertAccessVia("projectIdForItem", id, user);

    if (!status) {
      return response.error(res, {
        message: "status is required",
        statusCode: 400,
      });
    }

    const updatedItem = await checklistService.updateChecklistItemStatus(
      id,
      { status, comment, evidence_url },
      user,
    );

    return response.success(res, {
      data: updatedItem,
      message: "Checklist item status updated successfully",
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

    await access.assertAccessVia("projectIdForChecklist", id, req.user);
    const progressData = await checklistService.getChecklistProgress(id);

    return response.success(res, {
      data: progressData,
      message: "Checklist progress retrieved successfully",
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/my-items
 * Get all checklist items assigned to current user (business_user)
 * Query params: status (optional), checklistId (optional)
 */
async function getMyItems(req, res, next) {
  try {
    const userId = req.user.id;
    const { status, checklistId } = req.query;

    const filters = {};
    if (status) filters.status = status;
    if (checklistId) filters.checklistId = checklistId;

    const items = await checklistService.getMyChecklistItems(userId, filters, req.user);

    return response.success(res, {
      data: items,
      message: "User checklist items retrieved successfully",
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/checklists
 * Get all checklists with pagination and filtering
 * Query params: page, limit, status, release_name
 * Role: pm_ba, business_owner, admin
 */
async function getAllChecklists(req, res, next) {
  try {
    const { page = 1, limit = 20, status, release_name, project_id } = req.query;

    const filters = {};
    if (status) filters.status = status;
    if (release_name) filters.releaseName = release_name;
    if (project_id) filters.projectId = project_id;

    const result = await checklistService.getAllChecklists({
      page: parseInt(page),
      limit: parseInt(limit),
      filters,
      user: req.user,
    });

    return response.paginated(res, {
      data: result.checklists,
      page: result.pagination.currentPage,
      limit: result.pagination.limit,
      total: result.pagination.totalCount,
      message: "Checklists retrieved successfully",
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/v1/checklists/:id/items
 * Add a checklist item (project PM or admin)
 */
async function addChecklistItem(req, res, next) {
  try {
    const { id } = req.params;
    await access.assertAccessVia("projectIdForChecklist", id, req.user, { manage: true });
    const item = await checklistService.addChecklistItem(id, req.body, req.user);
    return response.created(res, { data: item, message: "Checklist item added" });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/v1/checklist-items/:id/evidence  (multipart, field "file")
 * Attach a screenshot as test evidence.
 * Role: business_user (own items only), pm_ba, admin
 */
async function uploadChecklistItemEvidence(req, res, next) {
  try {
    const item = await checklistService.uploadChecklistItemEvidence(req.params.id, req.file, req.user);
    return response.success(res, { data: item, message: "Screenshot attached" });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/checklist-items/:id/evidence
 * Stream a test's screenshot to project members.
 */
async function getChecklistItemEvidence(req, res, next) {
  try {
    await access.assertAccessVia("projectIdForItem", req.params.id, req.user);
    const { fullPath, contentType } = await checklistService.getChecklistItemEvidence(req.params.id);
    res.set("Content-Type", contentType);
    res.set("Cache-Control", "private, max-age=300");
    res.set("X-Content-Type-Options", "nosniff");
    return res.sendFile(fullPath);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  uploadChecklistItemEvidence,
  getChecklistItemEvidence,
  addChecklistItem,
  generateChecklist,
  getChecklist,
  updateChecklist,
  updateChecklistItem,
  deleteChecklistItem,
  assignChecklistItem,
  updateChecklistItemStatus,
  getChecklistProgress,
  getMyItems,
  getAllChecklists,
};
