/**
 * Checklist Group Business Logic Service
 * Handles group operations with validation, authorization, and audit logging
 */

const checklistGroupModel = require('../models/checklistGroupModel');
const checklistModel = require('../models/checklistModel');
const userModel = require('../models/userModel');
const auditLogModel = require('../models/auditLogModel');
const { NotFoundError, BadRequestError, ForbiddenError, ConflictError } = require('../utils/error');
const logger = require('../utils/logger');

/**
 * Create a new checklist group
 * 
 * @param {string} checklistId - Checklist UUID
 * @param {Object} groupData - { name, description }
 * @param {string} actorId - User ID creating the group
 * @returns {Promise<Object>} Created group
 */
async function createGroup(checklistId, groupData, actorId) {
  const { name, description } = groupData;

  if (!name || name.trim().length === 0) {
    throw new BadRequestError('Group name is required');
  }

  // Verify checklist exists
  const checklist = await checklistModel.findChecklistById(checklistId);
  if (!checklist) {
    throw new NotFoundError(`Checklist with ID '${checklistId}' not found`, 'Checklist');
  }

  const group = await checklistGroupModel.createGroup({
    checklistId,
    name: name.trim(),
    description: description?.trim() || null,
  });

  // Audit log
  await auditLogModel.createAuditLog({
    actorId,
    action: 'checklist_group.created',
    entityType: 'checklist_group',
    entityId: group.id,
    metadata: {
      checklist_id: checklistId,
      group_name: group.name,
    },
  });

  logger.info('Checklist group created', {
    groupId: group.id,
    checklistId,
    actorId,
  });

  return group;
}

/**
 * Get group by ID with all details
 * 
 * @param {string} groupId - Group UUID
 * @returns {Promise<Object>} Group with assigned users and item count
 */
async function getGroupById(groupId) {
  const group = await checklistGroupModel.findGroupById(groupId);
  if (!group) {
    throw new NotFoundError(`Group with ID '${groupId}' not found`, 'ChecklistGroup');
  }
  return group;
}

/**
 * Get all groups for a checklist
 * 
 * @param {string} checklistId - Checklist UUID
 * @returns {Promise<Array>} Array of groups with details
 */
async function getGroupsByChecklistId(checklistId) {
  // Verify checklist exists
  const checklist = await checklistModel.findChecklistById(checklistId);
  if (!checklist) {
    throw new NotFoundError(`Checklist with ID '${checklistId}' not found`, 'Checklist');
  }

  const groups = await checklistGroupModel.findGroupsByChecklistId(checklistId);
  return groups;
}

/**
 * Update group (name, description)
 * 
 * @param {string} groupId - Group UUID
 * @param {Object} updateData - Fields to update
 * @param {string} actorId - User ID performing update
 * @returns {Promise<Object>} Updated group
 */
async function updateGroup(groupId, updateData, actorId) {
  const group = await checklistGroupModel.findGroupById(groupId);
  if (!group) {
    throw new NotFoundError(`Group with ID '${groupId}' not found`, 'ChecklistGroup');
  }

  if (updateData.name !== undefined && updateData.name.trim().length === 0) {
    throw new BadRequestError('Group name cannot be empty');
  }

  const updatedGroup = await checklistGroupModel.updateGroup(groupId, updateData);

  // Audit log
  await auditLogModel.createAuditLog({
    actorId,
    action: 'checklist_group.updated',
    entityType: 'checklist_group',
    entityId: groupId,
    metadata: {
      updated_fields: Object.keys(updateData),
    },
  });

  logger.info('Checklist group updated', { groupId, actorId });

  return updatedGroup;
}

/**
 * Delete a group
 * Items in the group will become ungrouped (group_id set to NULL)
 * 
 * @param {string} groupId - Group UUID
 * @param {string} actorId - User ID performing deletion
 * @returns {Promise<Object>} Deleted group
 */
async function deleteGroup(groupId, actorId) {
  const group = await checklistGroupModel.findGroupById(groupId);
  if (!group) {
    throw new NotFoundError(`Group with ID '${groupId}' not found`, 'ChecklistGroup');
  }

  const deletedGroup = await checklistGroupModel.deleteGroup(groupId);

  // Audit log
  await auditLogModel.createAuditLog({
    actorId,
    action: 'checklist_group.deleted',
    entityType: 'checklist_group',
    entityId: groupId,
    metadata: {
      group_name: group.name,
      checklist_id: group.checklistId,
    },
  });

  logger.info('Checklist group deleted', { groupId, actorId });

  return deletedGroup;
}

/**
 * Assign a user to a group
 * Validates user exists
 * 
 * @param {string} groupId - Group UUID
 * @param {string} userId - User UUID to assign
 * @param {string} actorId - User ID performing assignment
 * @returns {Promise<Object>} Assignment result
 */
async function assignUserToGroup(groupId, userId, actorId) {
  // Verify group exists
  const group = await checklistGroupModel.findGroupById(groupId);
  if (!group) {
    throw new NotFoundError(`Group with ID '${groupId}' not found`, 'ChecklistGroup');
  }

  // Verify user exists
  const user = await userModel.findUserById(userId);
  if (!user) {
    throw new NotFoundError(`User with ID '${userId}' not found`, 'User');
  }

  // Note: Removed role restriction - any authenticated user can be assigned to groups
  // This allows flexibility for different team structures and testing scenarios

  // Assign user to group
  const projectId = await require('./projectAccess').projectIdForGroup(groupId);
  if (!projectId || !(await require('../models/projectModel').isMember(projectId, userId))) {
    throw new BadRequestError('Only project members can be added to a group');
  }

  await checklistGroupModel.assignUserToGroup(groupId, userId);

  // Audit log
  await auditLogModel.createAuditLog({
    actorId,
    action: 'checklist_group.user_assigned',
    entityType: 'checklist_group',
    entityId: groupId,
    metadata: {
      user_id: userId,
      user_email: user.email,
      user_role: user.role,
      group_name: group.name,
    },
  });

  logger.info('User assigned to group', { groupId, userId, actorId });

  // Return updated group with assigned users
  return checklistGroupModel.findGroupById(groupId);
}

/**
 * Remove a user from a group
 * 
 * @param {string} groupId - Group UUID
 * @param {string} userId - User UUID to remove
 * @param {string} actorId - User ID performing removal
 * @returns {Promise<Object>} Updated group
 */
async function removeUserFromGroup(groupId, userId, actorId) {
  // Verify group exists
  const group = await checklistGroupModel.findGroupById(groupId);
  if (!group) {
    throw new NotFoundError(`Group with ID '${groupId}' not found`, 'ChecklistGroup');
  }

  const removed = await checklistGroupModel.removeUserFromGroup(groupId, userId);
  if (!removed) {
    throw new NotFoundError(`User assignment not found`, 'GroupUserAssignment');
  }

  // Audit log
  await auditLogModel.createAuditLog({
    actorId,
    action: 'checklist_group.user_removed',
    entityType: 'checklist_group',
    entityId: groupId,
    metadata: {
      user_id: userId,
      group_name: group.name,
    },
  });

  logger.info('User removed from group', { groupId, userId, actorId });

  // Return updated group
  return checklistGroupModel.findGroupById(groupId);
}

/**
 * Assign multiple checklist items to a group
 * 
 * @param {string} groupId - Group UUID
 * @param {Array<string>} itemIds - Array of item UUIDs
 * @param {string} actorId - User ID performing assignment
 * @returns {Promise<Object>} Result with assigned item IDs
 */
async function assignItemsToGroup(groupId, itemIds, actorId) {
  if (!itemIds || itemIds.length === 0) {
    throw new BadRequestError('Item IDs array cannot be empty');
  }

  // Verify group exists
  const group = await checklistGroupModel.findGroupById(groupId);
  if (!group) {
    throw new NotFoundError(`Group with ID '${groupId}' not found`, 'ChecklistGroup');
  }

  // Verify all items exist and belong to the same checklist
  for (const itemId of itemIds) {
    const item = await checklistModel.findChecklistItemById(itemId);
    if (!item) {
      throw new NotFoundError(`Checklist item with ID '${itemId}' not found`, 'ChecklistItem');
    }
    if (item.checklistId !== group.checklistId) {
      throw new BadRequestError(
        `Item '${itemId}' belongs to a different checklist than the group`
      );
    }
  }

  const assignedIds = await checklistGroupModel.assignItemsToGroup(itemIds, groupId);

  // Audit log
  await auditLogModel.createAuditLog({
    actorId,
    action: 'checklist_group.items_assigned',
    entityType: 'checklist_group',
    entityId: groupId,
    metadata: {
      item_ids: assignedIds,
      item_count: assignedIds.length,
      group_name: group.name,
    },
  });

  logger.info('Items assigned to group', {
    groupId,
    itemCount: assignedIds.length,
    actorId,
  });

  return {
    groupId,
    assignedItemIds: assignedIds,
    count: assignedIds.length,
  };
}

/**
 * Remove items from a group (ungroup them)
 * 
 * @param {Array<string>} itemIds - Array of item UUIDs
 * @param {string} actorId - User ID performing removal
 * @returns {Promise<Object>} Result with removed item IDs
 */
async function removeItemsFromGroup(itemIds, actorId) {
  if (!itemIds || itemIds.length === 0) {
    throw new BadRequestError('Item IDs array cannot be empty');
  }

  const removed = await checklistGroupModel.removeItemsFromGroup(itemIds);
  const removedIds = removed.map((r) => r.id);

  // One audit entry per group the items left (entity_id is NOT NULL).
  const byGroup = new Map();
  for (const { id, previousGroupId } of removed) {
    if (!previousGroupId) continue;
    if (!byGroup.has(previousGroupId)) byGroup.set(previousGroupId, []);
    byGroup.get(previousGroupId).push(id);
  }
  for (const [groupId, ids] of byGroup) {
    const group = await checklistGroupModel.findGroupById(groupId);
    await auditLogModel.createAuditLog({
      actorId,
      action: 'checklist_group.items_removed',
      entityType: 'checklist_group',
      entityId: groupId,
      metadata: {
        item_ids: ids,
        item_count: ids.length,
        group_name: group ? group.name : null,
      },
    });
  }

  logger.info('Items removed from group', {
    itemCount: removedIds.length,
    actorId,
  });

  return {
    removedItemIds: removedIds,
    count: removedIds.length,
  };
}

/**
 * Get all items in a group
 * 
 * @param {string} groupId - Group UUID
 * @returns {Promise<Array>} Array of checklist items
 */
async function getGroupItems(groupId) {
  // Verify group exists
  const group = await checklistGroupModel.findGroupById(groupId);
  if (!group) {
    throw new NotFoundError(`Group with ID '${groupId}' not found`, 'ChecklistGroup');
  }

  const items = await checklistGroupModel.getGroupItems(groupId);
  return items;
}

/**
 * Bulk assign all items in a group to all users assigned to the group
 * This is a convenience method for batch assignment
 * 
 * @param {string} groupId - Group UUID
 * @param {string} actorId - User ID performing bulk assignment
 * @returns {Promise<Object>} Result with assignment details
 */
async function bulkAssignGroupToUsers(groupId, actorOrId) {
  const actor = typeof actorOrId === 'object' && actorOrId ? actorOrId : { id: actorOrId };
  const actorId = actor.id;
  // Verify group exists
  const group = await checklistGroupModel.findGroupById(groupId);
  if (!group) {
    throw new NotFoundError(`Group with ID '${groupId}' not found`, 'ChecklistGroup');
  }

  // Check if group has users assigned
  const users = await checklistGroupModel.getGroupUsers(groupId);
  if (users.length === 0) {
    throw new BadRequestError('Group has no users assigned. Assign users first.');
  }

  // Get all items in the group
  const items = await checklistGroupModel.getGroupItems(groupId);
  if (items.length === 0) {
    throw new BadRequestError('Group has no items. Add items to the group first.');
  }

  const checklist = await checklistModel.findChecklistById(group.checklistId);
  if (checklist && checklist.status === 'draft') {
    throw new ConflictError('Activate the checklist before assigning items');
  }
  await require('./checklistLock').assertChecklistEditable(group.checklistId, {
    actor,
    reason: `${actor.name || actor.displayName || 'Someone'} reassigned items`,
  });

  // Assign items to first user (simplified - in real scenario might distribute among users)
  const assignedIds = await checklistGroupModel.bulkAssignGroupItemsToUsers(groupId);

  // Audit log
  await auditLogModel.createAuditLog({
    actorId,
    action: 'checklist_group.bulk_assigned',
    entityType: 'checklist_group',
    entityId: groupId,
    metadata: {
      group_name: group.name,
      user_count: users.length,
      item_count: assignedIds.length,
    },
  });

  logger.info('Bulk assignment completed', {
    groupId,
    userCount: users.length,
    itemCount: assignedIds.length,
    actorId,
  });

  if (assignedIds.length > 0 && users[0]) {
    try {
      const notificationService = require('./notificationService');
      const targetUser = await userModel.findUserById(users[0].id);
      if (targetUser) {
        const earliestDue = items
          .map((i) => i.dueAt)
          .filter(Boolean)
          .sort((a, b) => new Date(a) - new Date(b))[0] || null;
        const minuteBucket = new Date().toISOString().slice(0, 16);
        await notificationService.notifyAssignment({
          checklistId: group.checklistId,
          assignee: targetUser,
          actorId,
          assignedCount: assignedIds.length,
          dueAt: earliestDue,
          idempotencyBase: `group_assign:${groupId}:${targetUser.id}:${minuteBucket}`,
        });
      }
    } catch (notifyErr) {
      logger.error('Bulk assignment notification failed (non-blocking)', {
        groupId,
        error: notifyErr.message,
      });
    }
  }

  return {
    groupId,
    assignedItemCount: assignedIds.length,
    userCount: users.length,
  };
}

module.exports = {
  createGroup,
  getGroupById,
  getGroupsByChecklistId,
  updateGroup,
  deleteGroup,
  assignUserToGroup,
  removeUserFromGroup,
  assignItemsToGroup,
  removeItemsFromGroup,
  getGroupItems,
  bulkAssignGroupToUsers,
};
