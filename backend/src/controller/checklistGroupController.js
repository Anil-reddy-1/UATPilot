/**
 * Checklist Group HTTP Controller Handlers
 * Receives Express requests, calls group service, and formats responses
 */

const checklistGroupService = require('../services/checklistGroupService');
const access = require('../services/projectAccess');
const response = require('../utils/response');

/**
 * POST /api/v1/checklists/:checklistId/groups
 * Create a new group for a checklist
 * Role: pm_ba, admin
 */
async function createGroup(req, res, next) {
  try {
    const { checklistId } = req.params;
    const { name, description } = req.body;
    const actorId = req.user.id;
    await access.assertAccessVia('projectIdForChecklist', checklistId, req.user, { manage: true });

    const group = await checklistGroupService.createGroup(
      checklistId,
      { name, description },
      actorId
    );

    return response.created(res, {
      data: group,
      message: 'Checklist group created successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/checklist-groups/:id
 * Get group by ID with details
 * Role: pm_ba, business_owner, business_user, admin
 */
async function getGroup(req, res, next) {
  try {
    const { id } = req.params;
    await access.assertAccessVia('projectIdForGroup', id, req.user);
    const group = await checklistGroupService.getGroupById(id);

    return response.success(res, {
      data: group,
      message: 'Group retrieved successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/checklists/:checklistId/groups
 * Get all groups for a checklist
 * Role: pm_ba, business_owner, business_user, admin
 */
async function getChecklistGroups(req, res, next) {
  try {
    const { checklistId } = req.params;
    await access.assertAccessVia('projectIdForChecklist', checklistId, req.user);
    const groups = await checklistGroupService.getGroupsByChecklistId(checklistId);

    return response.success(res, {
      data: groups,
      message: 'Checklist groups retrieved successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/v1/checklist-groups/:id
 * Update group (name, description)
 * Role: pm_ba, admin
 */
async function updateGroup(req, res, next) {
  try {
    const { id } = req.params;
    const updateData = req.body;
    const actorId = req.user.id;
    await access.assertAccessVia('projectIdForGroup', id, req.user, { manage: true });

    const updatedGroup = await checklistGroupService.updateGroup(id, updateData, actorId);

    return response.success(res, {
      data: updatedGroup,
      message: 'Group updated successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/v1/checklist-groups/:id
 * Delete a group (items become ungrouped)
 * Role: pm_ba, admin
 */
async function deleteGroup(req, res, next) {
  try {
    const { id } = req.params;
    const actorId = req.user.id;
    await access.assertAccessVia('projectIdForGroup', id, req.user, { manage: true });

    await checklistGroupService.deleteGroup(id, actorId);

    return response.success(res, {
      data: null,
      message: 'Group deleted successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/v1/checklist-groups/:id/assign-user
 * Assign a user to a group
 * Body: { user_id: string }
 * Role: pm_ba, admin
 */
async function assignUserToGroup(req, res, next) {
  try {
    const { id } = req.params;
    const { user_id } = req.body;
    const actorId = req.user.id;
    await access.assertAccessVia('projectIdForGroup', id, req.user, { manage: true });

    if (!user_id) {
      return response.error(res, {
        message: 'user_id is required',
        statusCode: 400,
      });
    }

    const group = await checklistGroupService.assignUserToGroup(id, user_id, actorId);

    return response.success(res, {
      data: group,
      message: 'User assigned to group successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/v1/checklist-groups/:id/users/:userId
 * Remove a user from a group
 * Role: pm_ba, admin
 */
async function removeUserFromGroup(req, res, next) {
  try {
    const { id, userId } = req.params;
    const actorId = req.user.id;
    await access.assertAccessVia('projectIdForGroup', id, req.user, { manage: true });

    const group = await checklistGroupService.removeUserFromGroup(id, userId, actorId);

    return response.success(res, {
      data: group,
      message: 'User removed from group successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/v1/checklist-groups/:id/assign-items
 * Assign multiple items to a group
 * Body: { item_ids: string[] }
 * Role: pm_ba, admin
 */
async function assignItemsToGroup(req, res, next) {
  try {
    const { id } = req.params;
    const { item_ids } = req.body;
    const actorId = req.user.id;
    await access.assertAccessVia('projectIdForGroup', id, req.user, { manage: true });

    if (!item_ids || !Array.isArray(item_ids)) {
      return response.error(res, {
        message: 'item_ids array is required',
        statusCode: 400,
      });
    }

    const result = await checklistGroupService.assignItemsToGroup(id, item_ids, actorId);

    return response.success(res, {
      data: result,
      message: 'Items assigned to group successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/v1/checklist-groups/remove-items
 * Remove items from their groups (ungroup)
 * Body: { item_ids: string[] }
 * Role: pm_ba, admin
 */
async function removeItemsFromGroup(req, res, next) {
  try {
    const { item_ids } = req.body;
    const actorId = req.user.id;
    for (const itemId of item_ids || []) {
      await access.assertAccessVia('projectIdForItem', itemId, req.user, { manage: true });
    }

    if (!item_ids || !Array.isArray(item_ids)) {
      return response.error(res, {
        message: 'item_ids array is required',
        statusCode: 400,
      });
    }

    const result = await checklistGroupService.removeItemsFromGroup(item_ids, actorId);

    return response.success(res, {
      data: result,
      message: 'Items removed from group successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/checklist-groups/:id/items
 * Get all items in a group
 * Role: pm_ba, business_owner, business_user, admin
 */
async function getGroupItems(req, res, next) {
  try {
    const { id } = req.params;
    await access.assertAccessVia('projectIdForGroup', id, req.user);
    const items = await checklistGroupService.getGroupItems(id);

    return response.success(res, {
      data: items,
      message: 'Group items retrieved successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/v1/checklist-groups/:id/bulk-assign
 * Bulk assign all items in group to all users in group
 * Role: pm_ba, admin
 */
async function bulkAssignGroup(req, res, next) {
  try {
    const { id } = req.params;
    const actorId = req.user.id;
    await access.assertAccessVia('projectIdForGroup', id, req.user, { manage: true });

    const result = await checklistGroupService.bulkAssignGroupToUsers(id, req.user);

    return response.success(res, {
      data: result,
      message: 'Bulk assignment completed successfully',
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createGroup,
  getGroup,
  getChecklistGroups,
  updateGroup,
  deleteGroup,
  assignUserToGroup,
  removeUserFromGroup,
  assignItemsToGroup,
  removeItemsFromGroup,
  getGroupItems,
  bulkAssignGroup,
};
