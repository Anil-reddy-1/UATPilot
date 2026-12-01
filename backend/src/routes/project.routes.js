/**
 * Project API Routes — base path /api/v1/projects
 * Visibility: admin ∪ project PM ∪ project members (enforced in projectService).
 */
const express = require('express');
const projectController = require('../controller/projectController');
const { authenticate, requireRole } = require('../middleware/auth');
const {
  validateCreateProject,
  validateUpdateProject,
  validateAddMembers,
} = require('../middleware/projectValidation');

const router = express.Router();
const ALL_ROLES = ['business_user', 'pm_ba', 'business_owner', 'admin'];

router.post('/', authenticate, requireRole('pm_ba', 'admin'), validateCreateProject, projectController.createProject);
router.get('/', authenticate, requireRole(...ALL_ROLES), projectController.listProjects);
router.get('/:id', authenticate, requireRole(...ALL_ROLES), projectController.getProject);
router.patch('/:id', authenticate, requireRole(...ALL_ROLES), validateUpdateProject, projectController.updateProject);
router.get('/:id/members', authenticate, requireRole(...ALL_ROLES), projectController.listMembers);
router.post('/:id/members', authenticate, requireRole(...ALL_ROLES), validateAddMembers, projectController.addMembers);
router.delete('/:id/members/:userId', authenticate, requireRole(...ALL_ROLES), projectController.removeMember);

module.exports = router;
