/**
 * Issue Service Layer
 * Business logic for issue reporting and management
 * Part of FR-006: Issue Reporting and FR-007: Jira Integration
 */

const issueModel = require('../models/issueModel');
const checklistModel = require('../models/checklistModel');
const auditLogModel = require('../models/auditLogModel');
const jiraService = require('./jiraService');
const logger = require('../utils/logger');
const { AppError } = require('../utils/error');

/**
 * Report a new issue for a checklist item
 * Creates local issue record and attempts Jira sync
 * 
 * @param {Object} params
 * @param {string} params.checklistItemId - UUID of checklist item
 * @param {string} params.reportedBy - User ID of reporter
 * @param {string} params.description - Issue description
 * @param {string} [params.severity] - Severity level (low, medium, high, critical)
 * @returns {Promise<Object>} Created issue with Jira details
 */
async function reportIssue({ checklistItemId, reportedBy, description, severity = 'medium' }) {
  // Validate inputs
  if (!checklistItemId || !reportedBy || !description) {
    throw new AppError('Checklist item ID, reporter, and description are required', 400);
  }

  // Validate severity
  const validSeverities = ['low', 'medium', 'high', 'critical'];
  if (!validSeverities.includes(severity)) {
    throw new AppError(`Severity must be one of: ${validSeverities.join(', ')}`, 400);
  }

  // 1. Verify checklist item exists and get context for Jira
  const checklistItem = await checklistModel.findChecklistItemById(checklistItemId);
  if (!checklistItem) {
    throw new AppError('Checklist item not found', 404);
  }

  // Get checklist and BRD details for Jira description
  const checklist = await checklistModel.findChecklistById(checklistItem.checklistId);
  if (!checklist || !checklist.brd) {
    throw new AppError('Associated checklist or BRD not found', 404);
  }

  // Get reporter details for Jira & notifications
  const pool = require('../config/db');
  const userResult = await pool.query('SELECT id, email, display_name FROM users WHERE id = $1', [reportedBy]);
  if (userResult.rows.length === 0) {
    throw new AppError('Reporter user not found', 404);
  }
  const reporter = {
    id: userResult.rows[0].id,
    email: userResult.rows[0].email,
    displayName: userResult.rows[0].display_name,
  };

  await require('./checklistLock').assertChecklistEditable(checklist.id, {
    actor: { id: reporter.id, name: reporter.displayName },
    reason: `${reporter.displayName || reporter.email} raised an issue`,
  });

  logger.info('Reporting issue for checklist item', {
    checklistItemId,
    reportedBy,
    severity,
    brdTitle: checklist.brd.title,
    releaseName: checklist.releaseName,
  });

  let jiraIssueKey = null;
  let jiraStatus = null;
  let jiraSyncStatus = null;
  let jiraSyncError = null;

  // 2. Attempt to create Jira issue
  try {
    const jiraResult = await jiraService.createJiraIssue({
      description,
      severity,
      checklistItemId,
      brdTitle: checklist.brd.title,
      releaseName: checklist.releaseName,
      reporterEmail: reporter.email,
      taskDescription: checklistItem.description,
    });

    jiraIssueKey = jiraResult.issueKey;
    jiraStatus = 'Open'; // Initial Jira status
    jiraSyncStatus = 'success';

    logger.info('Jira issue created successfully', {
      checklistItemId,
      jiraIssueKey,
    });
  } catch (jiraError) {
    // Don't fail the whole request if Jira is down
    // Store the issue locally and mark sync as failed
    logger.error('Failed to create Jira issue, storing locally', {
      checklistItemId,
      error: jiraError.message,
    });

    jiraSyncStatus = 'failed';
    jiraSyncError = jiraError.message;
    // Continue with local issue creation
  }

  // 3. Create local issue record
  const issue = await issueModel.createIssue({
    checklistItemId,
    reportedBy,
    description,
    severity,
    jiraIssueKey,
    jiraStatus,
    jiraSyncStatus,
    status: 'open',
  });

  // 4. Update checklist item status to 'issue_raised'
  await checklistModel.updateChecklistItem(checklistItemId, {
    status: 'issue_raised',
  });

  logger.info('Checklist item status updated to issue_raised', {
    checklistItemId,
  });

  // 5. Create audit log entry for issue reporting
  await auditLogModel.createAuditLog({
    actorId: reportedBy,
    action: 'issue.reported',
    entityType: 'issue',
    entityId: issue.id,
    metadata: {
      checklistItemId,
      severity,
      jiraIssueKey,
      jiraSyncStatus,
    },
  });

  // 6. Create audit log entry for Jira issue creation or failure
  if (jiraSyncStatus === 'success' && jiraIssueKey) {
    await auditLogModel.createAuditLog({
      actorId: null, // System action
      action: 'issue.jira_created',
      entityType: 'issue',
      entityId: issue.id,
      metadata: {
        jiraIssueKey,
        checklistItemId,
        severity,
        brdTitle: checklist.brd.title,
        releaseName: checklist.releaseName,
      },
    });
  } else if (jiraSyncStatus === 'failed') {
    await auditLogModel.createAuditLog({
      actorId: null,
      action: 'issue.jira_sync_failed',
      entityType: 'issue',
      entityId: issue.id,
      metadata: {
        checklistItemId,
        severity,
        error: jiraSyncError,
        brdTitle: checklist.brd.title,
        releaseName: checklist.releaseName,
      },
    });
  }

  const fullIssue = await issueModel.findIssueById(issue.id);

  // 7. Send Workflow E (Issue Reported) and Workflow F (Jira Confirmation or Failure Alert)
  try {
    const notificationService = require('./notificationService');
    await notificationService.notifyIssueReported({
      issue: fullIssue,
      checklistItem,
      checklist,
      brd: checklist.brd,
      reporter,
    });

    if (jiraSyncStatus === 'success' && jiraIssueKey) {
      await notificationService.notifyJiraTicketCreated({
        issue: fullIssue,
        checklistItem,
        checklist,
        brd: checklist.brd,
        reporter,
      });
    } else if (jiraSyncStatus === 'failed') {
      await notificationService.notifyJiraCreationFailed({
        issue: fullIssue,
        checklistItem,
        checklist,
        brd: checklist.brd,
        errorMessage: jiraSyncError,
        attemptKey: 'initial',
      });
    }
  } catch (notifyErr) {
    logger.error('Issue notification failed (non-blocking)', {
      issueId: issue.id,
      error: notifyErr.message,
    });
  }

  // Return issue with full context
  return fullIssue;
}

/**
 * List issues with optional filters
 * 
 * @param {Object} filters
 * @param {string} [filters.status] - Filter by issue status
 * @param {string} [filters.severity] - Filter by severity
 * @param {string} [filters.checklistItemId] - Filter by checklist item
 * @param {string} [filters.reportedBy] - Filter by reporter
 * @returns {Promise<Array>} List of issues with related data
 */
async function listIssues(filters = {}, user = null) {
  logger.debug('Listing issues', { filters });

  const scope = user ? (i) => require('./projectAccess').scopeSql(user, 'brds', i) : null;
  const issues = await issueModel.findIssues(filters, scope);
  
  logger.info('Issues retrieved', {
    count: issues.length,
    filters,
  });
  
  return issues;
}

/**
 * Get a single issue by ID
 * 
 * @param {string} issueId - Issue UUID
 * @returns {Promise<Object>} Issue with full context
 */
async function getIssueById(issueId) {
  const issue = await issueModel.findIssueById(issueId);
  
  if (!issue) {
    throw new AppError('Issue not found', 404);
  }
  
  return issue;
}

/**
 * Update issue status from Jira sync
 * Called by the polling worker (FR-008)
 * 
 * @param {string} issueId - Issue UUID
 * @param {string} newJiraStatus - Status from Jira
 * @param {string} jiraStatusCategory - Jira status category (new, indeterminate, done)
 * @returns {Promise<Object>} Updated issue
 */
async function syncIssueStatusFromJira(issueId, newJiraStatus, jiraStatusCategory) {
  const issue = await issueModel.findIssueById(issueId);
  
  if (!issue) {
    throw new AppError('Issue not found', 404);
  }

  // Map Jira status to our internal status
  const newInternalStatus = jiraService.mapJiraStatusToInternal(newJiraStatus, jiraStatusCategory);

  // Status unchanged: still re-run the (idempotent) follow-up steps, so a
  // retry after a half-finished update — or the safety-net poll — completes
  // whatever the first attempt didn't.
  if (issue.jiraStatus === newJiraStatus && issue.status === newInternalStatus) {
    if (['resolved', 'closed'].includes(issue.status)) {
      if (issue.checklistItemId) await handleIssueResolution(issue.checklistItemId, issue);
    } else {
      await blockSignoffForOpenIssue(issue, {
        reason: `Jira issue ${issue.jiraIssueKey || issue.id} is open`,
        forceItem: false,
        quietIfLocked: true,
        jiraStatus: newJiraStatus,
      });
    }
    return issue;
  }

  logger.info('Syncing issue status from Jira', {
    issueId,
    oldStatus: issue.status,
    newStatus: newInternalStatus,
    jiraStatus: newJiraStatus,
    jiraStatusCategory,
  });

  const becameResolved =
    ['resolved', 'closed'].includes(newInternalStatus) &&
    !['resolved', 'closed'].includes(issue.status);

  if (becameResolved) {
    return resolveIssue(issueId, {
      status: newInternalStatus,
      jiraStatus: newJiraStatus,
      jiraStatusCategory,
      source: 'jira',
    });
  }

  const reopened =
    ['resolved', 'closed'].includes(issue.status) &&
    ['open', 'assigned'].includes(newInternalStatus);

  const updatedIssue = await issueModel.updateIssue(issueId, {
    jiraStatus: newJiraStatus,
    status: newInternalStatus,
  });

  if (reopened) {
    await handleIssueReopened(issue, newJiraStatus);
  }

  await auditLogModel.createAuditLog({
    actorId: null, // System action
    action: 'issue.status_synced',
    entityType: 'issue',
    entityId: issueId,
    metadata: {
      oldStatus: issue.status,
      newStatus: newInternalStatus,
      jiraStatus: newJiraStatus,
      jiraStatusCategory,
    },
  });

  return updatedIssue;
}

/**
 * Resolve or close an issue — the single resolution path for both Jira sync
 * and manual PM triage. Reopens the checklist item for retesting only when it
 * has no other open issues (A1).
 *
 * @param {string} issueId
 * @param {Object} opts
 * @param {'resolved'|'closed'} opts.status
 * @param {string} [opts.note] - required for manual triage
 * @param {Object} [opts.actor] - user resolving manually (null for Jira)
 * @param {'manual'|'jira'} opts.source
 */
async function resolveIssue(issueId, { status, note = null, actor = null, source, jiraStatus, jiraStatusCategory } = {}) {
  const issue = await issueModel.findIssueById(issueId);
  if (!issue) throw new AppError('Issue not found', 404);
  if (!['resolved', 'closed'].includes(status)) {
    throw new AppError("Status must be 'resolved' or 'closed'", 400);
  }

  const fields = { status };
  if (note) fields.resolutionNote = note;
  if (jiraStatus) fields.jiraStatus = jiraStatus;
  const updatedIssue = await issueModel.updateIssue(issueId, fields);

  await auditLogModel.createAuditLog({
    actorId: actor ? actor.id : null,
    action: source === 'manual' ? 'issue.resolved_manually' : 'issue.status_synced',
    entityType: 'issue',
    entityId: issueId,
    metadata: {
      oldStatus: issue.status,
      newStatus: status,
      resolutionNote: note,
      jiraStatus: jiraStatus || null,
      jiraStatusCategory: jiraStatusCategory || null,
    },
  });

  if (source === 'manual' && issue.jiraIssueKey) {
    try {
      const name = actor ? actor.name || actor.displayName || actor.email || 'a PM' : 'a PM';
      await jiraService.addJiraComment(issue.jiraIssueKey, `Resolved in UATPilot by ${name}: ${note}`);
    } catch (err) {
      logger.warn('Failed to add Jira comment for manual resolution', { issueId, error: err.message });
    }
  }

  if (issue.checklistItemId) {
    await handleIssueResolution(issue.checklistItemId, updatedIssue);
  }
  return updatedIssue;
}

/**
 * An issue was reopened in Jira: an open issue must block sign-off again.
 * The checklist item goes back to issue_raised and a waiting sign-off is
 * withdrawn. A signed-off (approved) checklist is never touched; the event is
 * only recorded.
 */
async function handleIssueReopened(issue, jiraStatus) {
  const label = issue.jiraIssueKey || issue.id;
  await auditLogModel.createAuditLog({
    actorId: null,
    action: 'issue.reopened',
    entityType: 'issue',
    entityId: issue.id,
    metadata: { previousStatus: issue.status, jiraStatus },
  });

  await blockSignoffForOpenIssue(issue, {
    reason: `Jira issue ${label} was reopened`,
    forceItem: true,
    quietIfLocked: false,
    jiraStatus,
  });
}

/**
 * An open issue must block sign-off: withdraw a waiting sign-off and put the
 * checklist item back to issue_raised. Idempotent.
 *  - forceItem: move the item back from any status (a genuine reopen);
 *    otherwise only a "passed" item is moved (repairing a half-finished reopen).
 *  - quietIfLocked: on an approved checklist do nothing and don't audit again.
 */
async function blockSignoffForOpenIssue(issue, { reason, forceItem, quietIfLocked, jiraStatus }) {
  const item = issue.checklistItemId ? await checklistModel.findChecklistItemById(issue.checklistItemId) : null;
  if (!item) return;
  if (!forceItem && item.status !== 'completed') {
    // Nothing to repair on the item; still make sure no sign-off is waiting.
    const { rows } = await require('../config/db').query(
      `SELECT 1 FROM signoffs WHERE checklist_id = $1 AND status = 'ready' LIMIT 1`,
      [item.checklistId]
    );
    if (rows.length === 0) return;
  }

  try {
    await require('./checklistLock').assertChecklistEditable(item.checklistId, { actor: null, reason });
  } catch (err) {
    if (err.statusCode === 409) {
      if (quietIfLocked) return;
      await auditLogModel.createAuditLog({
        actorId: null,
        action: 'issue.reopened_after_signoff',
        entityType: 'issue',
        entityId: issue.id,
        metadata: { checklistId: item.checklistId, jiraStatus },
      });
      logger.warn('Jira issue reopened on a signed-off checklist; checklist left unchanged', { issueId: issue.id });
      return;
    }
    throw err;
  }

  if (item.status !== 'issue_raised') {
    await checklistModel.updateChecklistItem(item.id, { status: 'issue_raised', completedAt: null });
    await auditLogModel.createAuditLog({
      actorId: null,
      action: 'checklist_item.status_changed',
      entityType: 'checklist_item',
      entityId: item.id,
      metadata: {
        checklist_id: item.checklistId,
        old_status: item.status,
        new_status: 'issue_raised',
        reason: 'jira_issue_reopened',
      },
    });
  }
}

/**
 * The linked Jira ticket was deleted. Deleting a ticket isn't evidence the
 * problem was fixed, so the issue stays open; the project PM is asked to
 * resolve it in UATPilot. Idempotent.
 */
async function markIssueDeletedInJira(issueId) {
  const issue = await issueModel.findIssueById(issueId);
  if (!issue) throw new AppError('Issue not found', 404);
  if (issue.jiraSyncStatus === 'deleted') return issue;

  const updated = await issueModel.updateIssue(issueId, { jiraSyncStatus: 'deleted' });
  await auditLogModel.createAuditLog({
    actorId: null,
    action: 'issue.jira_deleted',
    entityType: 'issue',
    entityId: issueId,
    metadata: { jiraIssueKey: issue.jiraIssueKey },
  });

  try {
    const notificationService = require('./notificationService');
    const item = issue.checklistItemId ? await checklistModel.findChecklistItemById(issue.checklistItemId) : null;
    const [pm] = await notificationService.resolveCoordinators({ checklistId: item ? item.checklistId : null });
    if (pm) {
      await notificationService.createNotification({
        userId: pm.id,
        title: `Jira ticket ${issue.jiraIssueKey} was deleted`,
        message: `The UAT issue "${issue.description.slice(0, 120)}" is still open. Resolve it in UATPilot once it's fixed, or close it with a note.`,
        type: 'jira_issue_deleted',
        relatedEntityType: 'issue',
        relatedEntityId: issueId,
      });
    }
  } catch (err) {
    logger.error('Jira deletion notice failed (non-blocking)', { issueId, error: err.message });
  }
  return updated;
}

/**
 * Handle issue resolution - revert checklist item if no other open issues
 * Part of FR-008: Issue Resolution Monitoring
 * 
 * @param {string} checklistItemId - Checklist item UUID
 */
async function handleIssueResolution(checklistItemId, resolvedIssue = null) {
  const checklistItem = await checklistModel.findChecklistItemById(checklistItemId);
  
  if (!checklistItem) {
    logger.warn('Checklist item not found during issue resolution', { checklistItemId });
    return;
  }

  // Only handle items currently in issue_raised status
  if (checklistItem.status !== 'issue_raised') {
    logger.debug('Checklist item not in issue_raised status, skipping revert', {
      checklistItemId,
      currentStatus: checklistItem.status,
    });
    return;
  }

  // Check if there are any other open issues for this item
  const openIssueCount = await issueModel.countOpenIssuesByChecklistItem(checklistItemId);

  if (openIssueCount === 0) {
    // No more open issues - revert to in_progress
    // Business user still needs to confirm the checklist item itself
    await checklistModel.updateChecklistItem(checklistItemId, {
      status: 'in_progress',
    });

    logger.info('Checklist item reverted to in_progress after all issues resolved', {
      checklistItemId,
    });

    if (resolvedIssue) {
      try {
        const notificationService = require('./notificationService');
        const userModel = require('../models/userModel');
        const assignee = checklistItem.assignedTo
          ? await userModel.findUserById(checklistItem.assignedTo)
          : null;
        const checklist = await checklistModel.findChecklistById(checklistItem.checklistId);
        await notificationService.notifyIssueResolvedForRetesting({
          issue: resolvedIssue,
          checklistItem,
          checklist,
          brd: checklist?.brd || null,
          assignee,
        });
      } catch (notifyErr) {
        logger.error('Retest notification failed (non-blocking)', {
          checklistItemId,
          error: notifyErr.message,
        });
      }
    }

    // Create audit log
    await auditLogModel.createAuditLog({
      actorId: null, // System action
      action: 'checklist_item.status_reverted',
      entityType: 'checklist_item',
      entityId: checklistItemId,
      metadata: {
        oldStatus: 'issue_raised',
        newStatus: 'in_progress',
        reason: 'all_issues_resolved',
      },
    });
  } else {
    logger.debug('Checklist item still has open issues, keeping issue_raised status', {
      checklistItemId,
      openIssueCount,
    });
  }
}

/**
 * Retry failed Jira syncs
 * Can be called manually or by a scheduled job
 * 
 * @returns {Promise<Object>} Summary of retry results
 */
async function retryFailedJiraSyncs() {
  const failedIssues = await issueModel.findFailedSyncIssues();

  logger.info('Retrying failed Jira syncs', {
    count: failedIssues.length,
  });

  const results = {
    total: failedIssues.length,
    succeeded: 0,
    failed: 0,
    errors: [],
  };

  for (const issue of failedIssues) {
    try {
      // Get reporter email
      const pool = require('../config/db');
      const userResult = await pool.query('SELECT email FROM users WHERE id = $1', [issue.reportedBy]);
      const reporterEmail = userResult.rows[0]?.email || 'unknown@example.com';

      // Retry Jira creation
      const jiraResult = await jiraService.createJiraIssue({
        description: issue.description,
        severity: issue.severity,
        checklistItemId: issue.checklistItemId,
        brdTitle: issue.brd?.title || 'Unknown BRD',
        releaseName: issue.checklist?.releaseName || 'Unknown Release',
        reporterEmail,
      });

      // Update issue with Jira details
      const updatedIssue = await issueModel.updateIssue(issue.id, {
        jiraIssueKey: jiraResult.issueKey,
        jiraStatus: 'Open',
        jiraSyncStatus: 'success',
      });

      logger.info('Jira sync retry succeeded', {
        issueId: issue.id,
        jiraIssueKey: jiraResult.issueKey,
      });

      try {
        const notificationService = require('./notificationService');
        const userModel = require('../models/userModel');
        const checklistItem = issue.checklistItemId
          ? await checklistModel.findChecklistItemById(issue.checklistItemId)
          : null;
        const checklist = checklistItem?.checklistId
          ? await checklistModel.findChecklistById(checklistItem.checklistId)
          : issue.checklist || null;
        const reporter = issue.reportedBy ? await userModel.findUserById(issue.reportedBy) : null;
        await notificationService.notifyJiraTicketCreated({
          issue: updatedIssue,
          checklistItem,
          checklist,
          brd: checklist?.brd || issue.brd || null,
          reporter,
        });
      } catch (notifyErr) {
        logger.error('Jira retry confirmation notification failed (non-blocking)', {
          issueId: issue.id,
          error: notifyErr.message,
        });
      }

      results.succeeded++;
    } catch (error) {
      logger.error('Jira sync retry failed', {
        issueId: issue.id,
        error: error.message,
      });

      results.failed++;
      results.errors.push({
        issueId: issue.id,
        error: error.message,
      });
    }
  }

  return results;
}

/**
 * Manually retry Jira sync for a specific failed issue
 * Admin-only recovery endpoint for issues where initial Jira sync failed
 * Part of error handling & resilience hardening
 * 
 * @param {string} issueId - Issue UUID
 * @param {string} actorId - Admin user ID performing the retry
 * @returns {Promise<Object>} Updated issue with sync result
 */
async function retryJiraSyncForIssue(issueId, actorId) {
  // 1. Fetch the issue
  const issue = await issueModel.findIssueById(issueId);
  if (!issue) {
    throw new AppError('Issue not found', 404);
  }

  // 2. Check if issue already has a Jira ticket
  if (issue.jiraIssueKey && issue.jiraSyncStatus === 'success') {
    logger.info('Jira sync retry skipped - issue already synced', {
      issueId,
      jiraIssueKey: issue.jiraIssueKey,
    });
    return {
      ...issue,
      retryResult: 'already_synced',
      message: 'Issue is already successfully synced to Jira',
    };
  }

  // 3. Get context data for Jira (checklist, BRD, reporter)
  const checklistItem = await checklistModel.findChecklistItemById(issue.checklistItemId);
  if (!checklistItem) {
    throw new AppError('Associated checklist item not found', 404);
  }

  const checklist = await checklistModel.findChecklistById(checklistItem.checklistId);
  if (!checklist || !checklist.brd) {
    throw new AppError('Associated checklist or BRD not found', 404);
  }

  const pool = require('../config/db');
  const userResult = await pool.query('SELECT email, display_name FROM users WHERE id = $1', [issue.reportedBy]);
  if (userResult.rows.length === 0) {
    throw new AppError('Reporter user not found', 404);
  }
  const reporter = userResult.rows[0];

  logger.info('Manually retrying Jira sync', {
    issueId,
    actorId,
    previousSyncStatus: issue.jiraSyncStatus,
    previousJiraKey: issue.jiraIssueKey,
  });

  // 4. Attempt Jira sync
  let jiraIssueKey = issue.jiraIssueKey; // Preserve existing key if it exists
  let jiraStatus = issue.jiraStatus;
  let jiraSyncStatus = issue.jiraSyncStatus;
  let syncError = null;

  try {
    const jiraResult = await jiraService.createJiraIssue({
      description: issue.description,
      severity: issue.severity,
      checklistItemId: issue.checklistItemId,
      brdTitle: checklist.brd.title,
      releaseName: checklist.releaseName,
      reporterEmail: reporter.email,
    });

    jiraIssueKey = jiraResult.issueKey;
    jiraStatus = 'Open'; // Initial Jira status
    jiraSyncStatus = 'success';

    logger.info('Manual Jira sync retry successful', {
      issueId,
      jiraIssueKey,
      actorId,
    });
  } catch (jiraError) {
    syncError = jiraError.message;
    jiraSyncStatus = 'failed';

    logger.error('Manual Jira sync retry failed', {
      issueId,
      error: jiraError.message,
      actorId,
    });
  }

  // 5. Update issue with new sync status
  const updatedIssue = await issueModel.updateIssue(issueId, {
    jiraIssueKey,
    jiraStatus,
    jiraSyncStatus,
  });

  // 6. Create audit log entries
  await auditLogModel.createAuditLog({
    actorId,
    action: 'issue.jira_sync_retried',
    entityType: 'issue',
    entityId: issueId,
    metadata: {
      previous_sync_status: issue.jiraSyncStatus,
      new_sync_status: jiraSyncStatus,
      jiraIssueKey: jiraIssueKey || null,
      sync_error: syncError,
      checklistItemId: issue.checklistItemId,
    },
  });

  // Create jira_created audit entry if successful, and notify accordingly
  if (jiraSyncStatus === 'success' && jiraIssueKey) {
    await auditLogModel.createAuditLog({
      actorId: null, // System action (triggered by admin)
      action: 'issue.jira_created',
      entityType: 'issue',
      entityId: issueId,
      metadata: {
        jiraIssueKey,
        checklistItemId: issue.checklistItemId,
        severity: issue.severity,
        brdTitle: checklist.brd.title,
        releaseName: checklist.releaseName,
        manual_retry: true,
      },
    });
  }

  try {
    const notificationService = require('./notificationService');
    const reporterObj = {
      id: issue.reportedBy,
      email: reporter.email,
      displayName: reporter.display_name,
    };
    if (jiraSyncStatus === 'success' && jiraIssueKey) {
      await notificationService.notifyJiraTicketCreated({
        issue: updatedIssue,
        checklistItem,
        checklist,
        brd: checklist.brd,
        reporter: reporterObj,
      });
    } else if (jiraSyncStatus === 'failed') {
      await notificationService.notifyJiraCreationFailed({
        issue: updatedIssue,
        checklistItem,
        checklist,
        brd: checklist.brd,
        errorMessage: syncError,
        attemptKey: `manual_retry_${Date.now()}`,
      });
    }
  } catch (notifyErr) {
    logger.error('Manual Jira retry notification failed (non-blocking)', {
      issueId,
      error: notifyErr.message,
    });
  }

  logger.info('Manual Jira sync retry completed', {
    issueId,
    jiraSyncStatus,
    jiraIssueKey,
  });

  return {
    ...updatedIssue,
    retryResult: jiraSyncStatus,
    syncError,
  };
}

module.exports = {
  markIssueDeletedInJira,
  resolveIssue,
  reportIssue,
  listIssues,
  getIssueById,
  syncIssueStatusFromJira,
  handleIssueResolution,
  retryFailedJiraSyncs,
  retryJiraSyncForIssue,
};
