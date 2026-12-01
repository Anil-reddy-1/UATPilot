/**
 * Issue Controller
 * HTTP handlers for issue reporting and management
 * Part of FR-006 and FR-007
 */

const issueService = require('../services/issueService');
const access = require('../services/projectAccess');
const checklistModel = require('../models/checklistModel');
const responseUtil = require('../utils/response');
const { AppError } = require('../utils/error');
const logger = require('../utils/logger');

/**
 * POST /api/v1/checklist-items/:id/issues
 * Report an issue for a checklist item
 * Role: business_user (only for items assigned to them)
 */
async function reportIssue(req, res, next) {
  try {
    const checklistItemId = req.params.id;
    const { description, severity = 'medium' } = req.body;
    const userId = req.user.id;
    const userRole = req.user.role;

    // Validate required fields
    if (!description || description.trim().length === 0) {
      throw new AppError('Issue description is required', 400);
    }

    await access.assertAccessVia('projectIdForItem', checklistItemId, req.user);

    // Verify checklist item exists
    const checklistItem = await checklistModel.findChecklistItemById(checklistItemId);
    if (!checklistItem) {
      throw new AppError('Checklist item not found', 404);
    }

    // Authorization: business_user can only report issues for items assigned to them
    // pm_ba and admin can report issues for any item (override)
    if (userRole === 'business_user') {
      if (!checklistItem.assignedTo || checklistItem.assignedTo !== userId) {
        throw new AppError('You can only report issues for checklist items assigned to you', 403);
      }
    }

    logger.info('Reporting issue', {
      checklistItemId,
      userId,
      userRole,
      severity,
    });

    // Report the issue
    const issue = await issueService.reportIssue({
      checklistItemId,
      reportedBy: userId,
      description: description.trim(),
      severity,
    });

    logger.info('Issue reported successfully', {
      issueId: issue.id,
      checklistItemId,
      jiraIssueKey: issue.jiraIssueKey,
      jiraSyncStatus: issue.jiraSyncStatus,
    });

    // Return success with warning if Jira sync failed
    const response = {
      issue,
    };

    if (issue.jiraSyncStatus === 'failed') {
      response.warning = 'Issue was saved locally but Jira sync failed. It will be retried automatically.';
    }

    return responseUtil.created(res, { data: response, message: 'Issue reported successfully' });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/v1/issues
 * List all issues with optional filters
 * Role: pm_ba, business_owner, admin
 */
async function listIssues(req, res, next) {
  try {
    const { status, severity, checklist_item_id } = req.query;
    const userRole = req.user.role;

    // Build filters
    const filters = {};
    
    if (status) {
      filters.status = status;
    }
    
    if (severity) {
      filters.severity = severity;
    }
    
    if (checklist_item_id) {
      filters.checklistItemId = checklist_item_id;
    }

    logger.info('Listing issues', {
      userRole,
      filters,
    });

    const issues = await issueService.listIssues(filters, req.user);

    return responseUtil.success(res, {
      data: {
        issues,
        count: issues.length,
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/v1/issues/:id
 * Get a single issue by ID
 * Role: pm_ba, business_owner, business_user (if they reported it), admin
 */
async function getIssue(req, res, next) {
  try {
    const issueId = req.params.id;
    const userId = req.user.id;
    const userRole = req.user.role;

    await access.assertAccessVia('projectIdForIssue', issueId, req.user);
    const issue = await issueService.getIssueById(issueId);

    // Authorization: business_user can only view issues they reported
    if (userRole === 'business_user' && issue.reportedBy !== userId) {
      throw new AppError('You can only view issues you reported', 403);
    }

    return responseUtil.success(res, { data: { issue } });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/v1/checklist-items/:id/issues
 * Get all issues for a specific checklist item
 * Role: pm_ba, business_owner, business_user (if assigned to them), admin
 */
async function getChecklistItemIssues(req, res, next) {
  try {
    const checklistItemId = req.params.id;
    const userId = req.user.id;
    const userRole = req.user.role;
    await access.assertAccessVia('projectIdForItem', checklistItemId, req.user);

    // Verify checklist item exists
    const checklistItem = await checklistModel.findChecklistItemById(checklistItemId);
    if (!checklistItem) {
      throw new AppError('Checklist item not found', 404);
    }

    // Authorization: business_user can only view issues for items assigned to them
    if (userRole === 'business_user') {
      if (!checklistItem.assignedTo || checklistItem.assignedTo !== userId) {
        throw new AppError('You can only view issues for checklist items assigned to you', 403);
      }
    }

    const issues = await issueService.listIssues({ checklistItemId }, req.user);

    return responseUtil.success(res, {
      data: {
        issues,
        count: issues.length,
        checklistItem: {
          id: checklistItem.id,
          description: checklistItem.description,
          status: checklistItem.status,
        },
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/v1/issues/:id/retry-jira-sync
 * Manually retry Jira sync for a failed issue
 * Role: admin only (manual recovery endpoint)
 * Part of error handling & resilience hardening
 */
async function retryJiraSync(req, res, next) {
  try {
    const issueId = req.params.id;
    const actorId = req.user.id;

    logger.info('Manual Jira sync retry requested', {
      issueId,
      actorId,
      actorRole: req.user.role,
    });

    await access.assertAccessVia('projectIdForIssue', issueId, req.user, { manage: true });
    const result = await issueService.retryJiraSyncForIssue(issueId, actorId);

    // Return appropriate status based on result
    if (result.retryResult === 'success') {
      return responseUtil.success(res, {
        data: {
          issue: result,
          jiraIssueKey: result.jiraIssueKey,
        },
        message: 'Jira sync retry successful'
      });
    } else if (result.retryResult === 'already_synced') {
      return responseUtil.success(res, {
        data: {
          issue: result,
        },
        message: result.message
      });
    } else {
      // Sync failed again
      return res.status(502).json({
        error: {
          code: 'JIRA_SYNC_FAILED',
          message: `Jira sync retry failed: ${result.syncError}`,
        },
        data: result,
      });
    }
  } catch (error) {
    next(error);
  }
}

async function enhanceIssue(req, res, next) {
  try {
    const { text } = req.body;
    
    if (!text || text.trim() === '') {
      return responseUtil.error(res, {
        code: 'VALIDATION_ERROR',
        message: 'Text is required for enhancement',
      });
    }

    const geminiService = require('../services/geminiService');
    const enhancedText = await geminiService.enhanceIssueDescription(text);

    return responseUtil.success(res, {
      message: 'Issue description enhanced successfully',
      data: { enhancedText },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH /api/v1/issues/:id/status
 * Manually resolve/close an issue (project PM or admin)
 */
async function resolveIssueStatus(req, res, next) {
  try {
    const issueId = req.params.id;
    await access.assertAccessVia('projectIdForIssue', issueId, req.user, { manage: true });
    const issue = await issueService.resolveIssue(issueId, {
      status: req.body.status,
      note: req.body.resolution_note,
      actor: req.user,
      source: 'manual',
    });
    return responseUtil.success(res, { data: { issue }, message: 'Issue updated' });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  resolveIssueStatus,
  reportIssue,
  listIssues,
  getIssue,
  getChecklistItemIssues,
  retryJiraSync,
  enhanceIssue,
};
