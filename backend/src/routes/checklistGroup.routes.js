/**
 * Checklist Group API Routes
 * Base path: /api/v1
 */

const express = require('express');
const checklistGroupController = require('../controller/checklistGroupController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

/**
 * POST /api/v1/checklists/:checklistId/groups
 * Create a new group for a checklist
 * Body: { name: string, description?: string }
 * Role: pm_ba, admin
 */
router.post(
  '/checklists/:checklistId/groups',
  authenticate,
  requireRole('pm_ba', 'admin'),
  checklistGroupController.createGroup
);

/**
 * GET /api/v1/checklists/:checklistId/groups
 * Get all groups for a checklist
 * Role: pm_ba, business_owner, business_user, admin
 */
router.get(
  '/checklists/:checklistId/groups',
  authenticate,
  requireRole('pm_ba', 'business_owner', 'business_user', 'admin'),
  checklistGroupController.getChecklistGroups
);

/**
 * GET /api/v1/checklist-groups/:id
 * Get group by ID with details
 * Role: pm_ba, business_owner, business_user, admin
 */
router.get(
  '/checklist-groups/:id',
  authenticate,
  requireRole('pm_ba', 'business_owner', 'business_user', 'admin'),
  checklistGroupController.getGroup
);

/**
 * PATCH /api/v1/checklist-groups/:id
 * Update group (name, description)
 * Body: { name?: string, description?: string }
 * Role: pm_ba, admin
 */
router.patch(
  '/checklist-groups/:id',
  authenticate,
  requireRole('pm_ba', 'admin'),
  checklistGroupController.updateGroup
);

/**
 * DELETE /api/v1/checklist-groups/:id
 * Delete a group (items become ungrouped)
 * Role: pm_ba, admin
 */
router.delete(
  '/checklist-groups/:id',
  authenticate,
  requireRole('pm_ba', 'admin'),
  checklistGroupController.deleteGroup
);

/**
 * POST /api/v1/checklist-groups/:id/assign-user
 * Assign a user to a group
 * Body: { user_id: string }
 * Role: pm_ba, admin
 */
router.post(
  '/checklist-groups/:id/assign-user',
  authenticate,
  requireRole('pm_ba', 'admin'),
  checklistGroupController.assignUserToGroup
);

/**
 * DELETE /api/v1/checklist-groups/:id/users/:userId
 * Remove a user from a group
 * Role: pm_ba, admin
 */
router.delete(
  '/checklist-groups/:id/users/:userId',
  authenticate,
  requireRole('pm_ba', 'admin'),
  checklistGroupController.removeUserFromGroup
);

/**
 * POST /api/v1/checklist-groups/:id/assign-items
 * Assign multiple items to a group
 * Body: { item_ids: string[] }
 * Role: pm_ba, admin
 */
router.post(
  '/checklist-groups/:id/assign-items',
  authenticate,
  requireRole('pm_ba', 'admin'),
  checklistGroupController.assignItemsToGroup
);

/**
 * POST /api/v1/checklist-groups/remove-items
 * Remove items from their groups (ungroup)
 * Body: { item_ids: string[] }
 * Role: pm_ba, admin
 */
router.post(
  '/checklist-groups/remove-items',
  authenticate,
  requireRole('pm_ba', 'admin'),
  checklistGroupController.removeItemsFromGroup
);

/**
 * GET /api/v1/checklist-groups/:id/items
 * Get all items in a group
 * Role: pm_ba, business_owner, business_user, admin
 */
router.get(
  '/checklist-groups/:id/items',
  authenticate,
  requireRole('pm_ba', 'business_owner', 'business_user', 'admin'),
  checklistGroupController.getGroupItems
);

/**
 * POST /api/v1/checklist-groups/:id/bulk-assign
 * Bulk assign all items in group to all users in group
 * Role: pm_ba, admin
 */
router.post(
  '/checklist-groups/:id/bulk-assign',
  authenticate,
  requireRole('pm_ba', 'admin'),
  checklistGroupController.bulkAssignGroup
);

module.exports = router;
