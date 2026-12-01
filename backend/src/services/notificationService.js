/**
 * Notification Orchestration Service
 * Determines recipients, creates traceable notification records in PostgreSQL,
 * prevents duplicates via idempotency keys, and triggers Brevo email delivery.
 */

const pool = require('../config/db');
const config = require('../config/env');
const notificationModel = require('../models/notificationModel');
const userModel = require('../models/userModel');
const checklistModel = require('../models/checklistModel');
const brdModel = require('../models/brdModel');
const emailService = require('./emailService');
const { EMAIL_TYPES, buildEmail } = require('./emailTemplateService');
const logger = require('../utils/logger');
const { NotFoundError } = require('../utils/error');

async function createNotification(data) {
  logger.debug('Creating notification', { userId: data.userId, type: data.type });
  const result = await notificationModel.createNotification(data);
  return result?.notification ? result.notification : result;
}

async function getNotificationsByUser(userId, pagination = {}) {
  const notifications = await notificationModel.getNotificationsByUser(userId, pagination);
  const unreadCount = await notificationModel.getUnreadNotificationCount(userId);
  return {
    notifications,
    unreadCount,
  };
}

async function markNotificationAsRead(id, userId) {
  const notification = await notificationModel.markNotificationAsRead(id, userId);
  if (!notification) {
    throw new NotFoundError('Notification not found or access denied');
  }
  return notification;
}

async function markAllNotificationsAsRead(userId) {
  return notificationModel.markAllNotificationsAsRead(userId);
}

/**
 * Resolve unique coordinator user records (actor + BRD uploader, falling back to pm_ba).
 */
async function resolveProjectId({ projectId = null, brd = null, checklistId = null } = {}) {
  if (projectId) return projectId;
  const access = require('./projectAccess');
  if (brd && brd.projectId) return brd.projectId;
  if (brd && brd.id) {
    const id = await access.projectIdForBrd(brd.id);
    if (id) return id;
  }
  if (checklistId) return access.projectIdForChecklist(checklistId);
  return null;
}

const toRecipient = (u) => ({ id: u.id, email: u.email, displayName: u.display_name, role: u.role });

/**
 * Coordinator for a project = its PM. Falls back to all admins when the PM
 * can't be emailed or the project can't be resolved.
 */
async function resolveCoordinators({ projectId = null, brd = null, checklistId = null } = {}) {
  try {
    const pid = await resolveProjectId({ projectId, brd, checklistId });
    if (pid) {
      const res = await pool.query(
        `SELECT u.* FROM projects p JOIN users u ON u.id = p.pm_id WHERE p.id = $1`,
        [pid]
      );
      const pmUser = res.rows[0];
      if (pmUser && pmUser.email) return [toRecipient(pmUser)];
    }
    const admins = await pool.query(
      `SELECT * FROM users WHERE role = 'admin' AND email IS NOT NULL AND email <> '' ORDER BY created_at ASC`
    );
    return admins.rows.map(toRecipient);
  } catch (err) {
    logger.warn('Failed to resolve coordinators', { error: err.message });
    return [];
  }
}

/**
 * Resolve all Business Owner user records.
 */
async function resolveBusinessOwners({ projectId = null } = {}) {
  if (projectId) {
    try {
      const res = await pool.query(
        `SELECT u.* FROM project_members m JOIN users u ON u.id = m.user_id
         WHERE m.project_id = $1 AND u.role = 'business_owner' ORDER BY u.created_at ASC`,
        [projectId]
      );
      if (res.rows.length > 0) {
        return res.rows.map((u) => ({ id: u.id, email: u.email, displayName: u.display_name, role: u.role }));
      }
      // Fallback: admins + the project's PM
      const fb = await pool.query(
        `SELECT u.* FROM users u WHERE u.role = 'admin'
         UNION SELECT u.* FROM users u JOIN projects p ON p.pm_id = u.id WHERE p.id = $1`,
        [projectId]
      );
      return fb.rows.map((u) => ({ id: u.id, email: u.email, displayName: u.display_name, role: u.role }));
    } catch (err) {
      logger.warn('Failed to resolve project business owners', { projectId, error: err.message });
      return [];
    }
  }
  try {
    const res = await pool.query(
      "SELECT * FROM users WHERE role = 'business_owner' ORDER BY created_at ASC;"
    );
    return res.rows.map((u) => ({
      id: u.id,
      email: u.email,
      displayName: u.display_name,
      role: u.role,
    }));
  } catch (err) {
    logger.warn('Failed to query business_owner users', { error: err.message });
    return [];
  }
}

/**
 * Load checklist and BRD context safely.
 */
async function resolveChecklistAndBrd(checklistId, existingChecklist = null, existingBrd = null) {
  let checklist = existingChecklist;
  if (!checklist && checklistId) {
    checklist = await checklistModel.findChecklistById(checklistId);
  }
  let brd = existingBrd || checklist?.brd || null;
  if ((!brd || !brd.uploadedBy) && checklist?.brdId) {
    brd = await brdModel.findBrdById(checklist.brdId);
  }
  const projectName = brd?.title || checklist?.releaseName || 'UAT Project';
  const checklistName = checklist?.releaseName || projectName;
  return { checklist, brd, projectName, checklistName };
}

/**
 * Persist notification row (idempotently when idempotencyKey provided)
 * and trigger Brevo email delivery. Never throws to callers.
 */
async function dispatchNotificationAndEmail({
  user,
  type,
  title,
  relatedEntityType = null,
  relatedEntityId = null,
  data,
  idempotencyKey = null,
  scheduledAt = new Date(),
}) {
  if (!user || !user.id) {
    logger.warn('Skipping notification dispatch: missing user record', { type });
    return { skipped: true, reason: 'missing_user' };
  }

  try {
    const built = buildEmail(type, {
      ...data,
      recipientName: user.displayName || user.email,
    });

    const createResult = await notificationModel.createNotification({
      userId: user.id,
      title: title || built.subject,
      message: built.summaryMessage,
      type,
      relatedEntityType,
      relatedEntityId,
      recipientEmail: user.email || null,
      subject: built.subject,
      templateId: built.templateId,
      templateParams: built.params,
      scheduledAt,
      deliveryStatus: 'pending',
      idempotencyKey,
    });

    const notification = createResult?.notification || createResult;
    const created = createResult?.created !== undefined ? createResult.created : true;

    if (!created) {
      logger.debug('Duplicate notification suppressed by idempotency key', {
        type,
        userId: user.id,
        idempotencyKey,
      });
      return { skipped: true, duplicate: true, notification };
    }

    const emailResult = await emailService.sendTemplatedEmail({
      notificationId: notification.id,
      type,
      to: user.email,
      toName: user.displayName || user.email,
      data: {
        ...data,
        recipientName: user.displayName || user.email,
      },
    });

    return { notification, emailResult };
  } catch (error) {
    logger.error('Notification dispatch failed (non-blocking)', {
      type,
      userId: user.id,
      error: error.message,
    });
    return { error: error.message };
  }
}

/**
 * Workflows A & B: UAT Assignment Email (Business User) + Assignment Confirmation (Coordinator)
 */
async function notifyAssignment({
  checklistId,
  assignee,
  actorId,
  assignedCount = 1,
  dueAt = null,
  itemDescription = null,
  idempotencyBase = null,
}) {
  try {
    const { checklist, brd, projectName, checklistName } = await resolveChecklistAndBrd(checklistId);
    const clientUrl = config.clientUrl;
    const userChecklistUrl = `${clientUrl}/dashboard/business-user?checklist=${checklistId}`;
    const coordinatorChecklistUrl = `${clientUrl}/checklist/${checklistId}/review`;

    // Query total items assigned to this user on this checklist if count not explicitly passed
    let effectiveCount = assignedCount;
    try {
      const items = await checklistModel.findChecklistItems(checklistId, assignee.id);
      if (Array.isArray(items) && items.length > 0) {
        effectiveCount = items.length;
      }
    } catch {
      // Keep provided assignedCount
    }

    // A. Email to Business User
    await dispatchNotificationAndEmail({
      user: assignee,
      type: EMAIL_TYPES.UAT_ASSIGNMENT,
      title: `New UAT Assignment: ${projectName}`,
      relatedEntityType: 'checklist',
      relatedEntityId: checklistId,
      idempotencyKey: idempotencyBase ? `${idempotencyBase}:user:${assignee.id}` : null,
      data: {
        projectName,
        checklistName,
        checklistId,
        assignedCount: effectiveCount,
        dueAt,
        itemDescription,
        checklistUrl: userChecklistUrl,
      },
    });

    // B. Confirmation Email to Coordinator(s)
    const coordinators = await resolveCoordinators({ brd, checklistId });

    for (const coordinator of coordinators) {
      await dispatchNotificationAndEmail({
        user: coordinator,
        type: EMAIL_TYPES.ASSIGNMENT_CONFIRMATION,
        title: `Assignment Confirmed: ${projectName}`,
        relatedEntityType: 'checklist',
        relatedEntityId: checklistId,
        idempotencyKey: idempotencyBase
          ? `${idempotencyBase}:coordinator:${coordinator.id}`
          : null,
        data: {
          projectName,
          checklistId,
          assigneeName: assignee.displayName || assignee.email,
          assigneeEmail: assignee.email,
          assignedCount: effectiveCount,
          dueAt,
          assignmentStatus: 'Confirmed & Saved',
          checklistUrl: coordinatorChecklistUrl,
        },
      });
    }
  } catch (error) {
    logger.error('notifyAssignment failed (non-blocking)', {
      checklistId,
      assigneeId: assignee?.id,
      error: error.message,
    });
  }
}

/**
 * Workflow C: Upcoming Deadline Reminder (<= 2 days away, status = pending / Not Started)
 */
async function notifyUpcomingDeadlineReminder({
  assignee,
  checklistId,
  projectName,
  checklistName,
  pendingCount,
  dueAt,
  thresholdKey,
}) {
  const checklistUrl = `${config.clientUrl}/dashboard/business-user?checklist=${checklistId}`;
  return dispatchNotificationAndEmail({
    user: assignee,
    type: EMAIL_TYPES.DEADLINE_REMINDER,
    title: `UAT Deadline Reminder: ${projectName}`,
    relatedEntityType: 'checklist',
    relatedEntityId: checklistId,
    idempotencyKey: thresholdKey,
    data: {
      projectName,
      checklistName,
      pendingCount,
      dueAt,
      checklistUrl,
    },
  });
}

/**
 * Workflow D: Final-Day Urgent Escalation (Business User + Coordinator)
 */
async function notifyFinalDayUrgentEscalation({
  assignee,
  brdUploadedBy = null,
  checklistId,
  projectName,
  untouchedCount,
  dueAt,
  thresholdKey,
}) {
  const userChecklistUrl = `${config.clientUrl}/dashboard/business-user?checklist=${checklistId}`;
  const coordinatorChecklistUrl = `${config.clientUrl}/checklist/${checklistId}/review`;

  const userRes = await dispatchNotificationAndEmail({
    user: assignee,
    type: EMAIL_TYPES.URGENT_ESCALATION_USER,
    title: `URGENT: Final Day UAT Testing — ${projectName}`,
    relatedEntityType: 'checklist',
    relatedEntityId: checklistId,
    idempotencyKey: `${thresholdKey}:user:${assignee.id}`,
    data: {
      projectName,
      untouchedCount,
      dueAt,
      checklistUrl: userChecklistUrl,
    },
  });

  const coordinators = await resolveCoordinators({ checklistId });
  const coordinatorResults = [];
  for (const coordinator of coordinators) {
    const res = await dispatchNotificationAndEmail({
      user: coordinator,
      type: EMAIL_TYPES.URGENT_ESCALATION_COORDINATOR,
      title: `URGENT Escalation: ${untouchedCount} Untouched Item(s) — ${projectName}`,
      relatedEntityType: 'checklist',
      relatedEntityId: checklistId,
      idempotencyKey: `${thresholdKey}:coordinator:${coordinator.id}`,
      data: {
        projectName,
        checklistId,
        assigneeName: assignee.displayName || assignee.email,
        assigneeEmail: assignee.email,
        untouchedCount,
        dueAt,
        checklistUrl: coordinatorChecklistUrl,
      },
    });
    coordinatorResults.push(res);
  }

  return { userRes, coordinatorResults };
}

/**
 * Workflow E: UAT Issue Reported Email (to PM/Coordinator)
 */
async function notifyIssueReported({ issue, checklistItem, checklist, brd, reporter }) {
  try {
    const { projectName } = await resolveChecklistAndBrd(checklist?.id, checklist, brd);
    const fullBrd = brd?.uploadedBy ? brd : checklist?.brdId ? await brdModel.findBrdById(checklist.brdId) : brd;
    const coordinators = await resolveCoordinators({ brd: fullBrd, checklistId: checklist?.id });
    const issueUrl = `${config.clientUrl}/dashboard/pm-ba/progress`;

    for (const coordinator of coordinators) {
      await dispatchNotificationAndEmail({
        user: coordinator,
        type: EMAIL_TYPES.ISSUE_REPORTED,
        title: `UAT Issue Reported: ${projectName}`,
        relatedEntityType: 'issue',
        relatedEntityId: issue.id,
        idempotencyKey: `issue_reported:${issue.id}:${coordinator.id}`,
        data: {
          projectName,
          checklistItemTitle: checklistItem.description,
          issueDescription: issue.description,
          severity: issue.severity,
          reporterName: reporter.displayName || reporter.email,
          reportedAt: issue.createdAt || new Date(),
          issueUrl,
        },
      });
    }
  } catch (error) {
    logger.error('notifyIssueReported failed (non-blocking)', {
      issueId: issue?.id,
      error: error.message,
    });
  }
}

/**
 * Workflow F (Success): Jira Ticket Creation Confirmation (Reporter + Coordinator)
 */
async function notifyJiraTicketCreated({ issue, checklistItem, checklist, brd, reporter }) {
  if (!issue || issue.jiraSyncStatus !== 'success' || !issue.jiraIssueKey) {
    return;
  }

  try {
    const { projectName } = await resolveChecklistAndBrd(checklist?.id, checklist, brd);
    const fullBrd = brd?.uploadedBy ? brd : checklist?.brdId ? await brdModel.findBrdById(checklist.brdId) : brd;
    const coordinators = await resolveCoordinators({ brd: fullBrd, checklistId: checklist?.id });

    const jiraBaseUrl = (config.jira?.baseUrl || '').replace(/\/+$/, '');
    const jiraIssueUrl = jiraBaseUrl ? `${jiraBaseUrl}/browse/${issue.jiraIssueKey}` : issue.jiraIssueKey;
    const issueTitle = issue.description?.slice(0, 100) || checklistItem?.description || 'UAT Issue';

    const recipients = new Map();
    if (reporter && reporter.id && reporter.email) {
      recipients.set(reporter.id, { user: reporter, isCoordinator: false });
    }
    for (const coordinator of coordinators) {
      recipients.set(coordinator.id, { user: coordinator, isCoordinator: true });
    }

    for (const [recipientId, entry] of recipients.entries()) {
      const checklistUrl = entry.isCoordinator
        ? `${config.clientUrl}/checklist/${checklist?.id || checklistItem?.checklistId}/review`
        : `${config.clientUrl}/dashboard/business-user?checklist=${checklist?.id || checklistItem?.checklistId}`;

      await dispatchNotificationAndEmail({
        user: entry.user,
        type: EMAIL_TYPES.JIRA_CREATED,
        title: `Jira Ticket Created: ${issue.jiraIssueKey}`,
        relatedEntityType: 'issue',
        relatedEntityId: issue.id,
        idempotencyKey: `jira_created:${issue.id}:${issue.jiraIssueKey}:${recipientId}`,
        data: {
          projectName,
          issueTitle,
          jiraIssueKey: issue.jiraIssueKey,
          jiraIssueUrl,
          issueStatus: issue.jiraStatus || 'Open',
          checklistUrl,
        },
      });
    }
  } catch (error) {
    logger.error('notifyJiraTicketCreated failed (non-blocking)', {
      issueId: issue?.id,
      error: error.message,
    });
  }
}

/**
 * Workflow F (Failure): Record and alert Coordinator when Jira ticket creation fails
 */
async function notifyJiraCreationFailed({ issue, checklistItem, checklist, brd, errorMessage, attemptKey = 'initial' }) {
  try {
    const { projectName } = await resolveChecklistAndBrd(checklist?.id, checklist, brd);
    const fullBrd = brd?.uploadedBy ? brd : checklist?.brdId ? await brdModel.findBrdById(checklist.brdId) : brd;
    const coordinators = await resolveCoordinators({ brd: fullBrd, checklistId: checklist?.id });
    const issueUrl = `${config.clientUrl}/dashboard/pm-ba/progress`;

    for (const coordinator of coordinators) {
      await dispatchNotificationAndEmail({
        user: coordinator,
        type: EMAIL_TYPES.JIRA_SYNC_FAILED,
        title: `Jira Ticket Creation Failed: ${projectName}`,
        relatedEntityType: 'issue',
        relatedEntityId: issue.id,
        idempotencyKey: `jira_failed:${issue.id}:${attemptKey}:${coordinator.id}`,
        data: {
          projectName,
          issueTitle: issue.description?.slice(0, 100) || checklistItem?.description || 'UAT Issue',
          errorMessage,
          issueUrl,
        },
      });
    }
  } catch (error) {
    logger.error('notifyJiraCreationFailed failed (non-blocking)', {
      issueId: issue?.id,
      error: error.message,
    });
  }
}

/**
 * Workflow G: Retesting Notification (to Original Assigned Business User)
 */
async function notifyIssueResolvedForRetesting({ issue, checklistItem, checklist, brd, assignee }) {
  try {
    const targetUser = assignee || (issue.reportedBy ? await userModel.findUserById(issue.reportedBy) : null);
    if (!targetUser) {
      logger.warn('No recipient found for retesting notification', { issueId: issue?.id });
      return;
    }

    const checklistId = checklist?.id || checklistItem?.checklistId;
    const { projectName } = await resolveChecklistAndBrd(checklistId, checklist, brd);
    const jiraBaseUrl = (config.jira?.baseUrl || '').replace(/\/+$/, '');
    const jiraIssueUrl =
      jiraBaseUrl && issue.jiraIssueKey ? `${jiraBaseUrl}/browse/${issue.jiraIssueKey}` : issue.jiraIssueKey || 'N/A';
    const checklistUrl = `${config.clientUrl}/dashboard/business-user?checklist=${checklistId}`;

    await dispatchNotificationAndEmail({
      user: targetUser,
      type: EMAIL_TYPES.RETESTING_REQUIRED,
      title: `UAT Retesting Required: ${projectName}`,
      relatedEntityType: 'issue',
      relatedEntityId: issue.id,
      idempotencyKey: `retesting:${issue.id}:${issue.jiraIssueKey || 'resolved'}`,
      data: {
        projectName,
        checklistItemTitle: checklistItem?.description || issue.checklistItem?.description || 'UAT Checklist Item',
        issueSummary: issue.description,
        jiraIssueKey: issue.jiraIssueKey || 'N/A',
        jiraIssueUrl,
        checklistUrl,
      },
    });
  } catch (error) {
    logger.error('notifyIssueResolvedForRetesting failed (non-blocking)', {
      issueId: issue?.id,
      error: error.message,
    });
  }
}

/**
 * Workflow H: Final Sign-Off Ready Email (to Business Owner & Coordinator)
 */
async function notifySignoffReady({ signoff, checklist, brd = null, completionStats, actorId = null }) {
  try {
    const { projectName, brd: resolvedBrd } = await resolveChecklistAndBrd(checklist?.id, checklist, brd);
    const coordinators = await resolveCoordinators({ brd: resolvedBrd, checklistId: checklist?.id });
    const businessOwners = await resolveBusinessOwners({
      projectId: await resolveProjectId({ brd: resolvedBrd, checklistId: checklist?.id }),
    });

    const recipients = new Map();
    for (const owner of businessOwners) {
      recipients.set(owner.id, { user: owner, isBusinessOwner: true });
    }
    for (const coordinator of coordinators) {
      if (!recipients.has(coordinator.id)) {
        recipients.set(coordinator.id, { user: coordinator, isBusinessOwner: false });
      }
    }

    for (const [recipientId, entry] of recipients.entries()) {
      const signoffUrl = entry.isBusinessOwner
        ? `${config.clientUrl}/dashboard/business-owner/signoff/${signoff.id}`
        : `${config.clientUrl}/dashboard/pm-ba/signoff/${signoff.id}`;

      await dispatchNotificationAndEmail({
        user: entry.user,
        type: EMAIL_TYPES.SIGNOFF_READY,
        title: `UAT Sign-Off Pending Approval: ${projectName}`,
        relatedEntityType: 'signoff',
        relatedEntityId: signoff.id,
        idempotencyKey: `signoff_ready:${signoff.id}:${recipientId}`,
        data: {
          signoffId: signoff.id,
          projectName,
          completionStatus: 'All Checklist Items Passed — Pending Human Approval',
          totalItems: completionStats?.total ?? 0,
          passedItems: completionStats?.completed ?? 0,
          isBusinessOwner: entry.isBusinessOwner,
          signoffUrl,
        },
      });
    }
  } catch (error) {
    logger.error('notifySignoffReady failed (non-blocking)', {
      signoffId: signoff?.id,
      error: error.message,
    });
  }
}

/**
 * Workflow I: Sign-Off Decision Email (to Coordinator)
 */
async function notifySignoffDecision({ signoff, checklist, brd = null, decider, decision, comments = null }) {
  try {
    const { projectName, brd: resolvedBrd } = await resolveChecklistAndBrd(
      signoff?.checklistId || checklist?.id,
      checklist,
      brd
    );
    const coordinators = await resolveCoordinators({
      brd: resolvedBrd,
      checklistId: signoff?.checklistId || checklist?.id,
    });
    const signoffUrl = `${config.clientUrl}/dashboard/pm-ba/signoff/${signoff.id}`;

    for (const coordinator of coordinators) {
      await dispatchNotificationAndEmail({
        user: coordinator,
        type: EMAIL_TYPES.SIGNOFF_DECISION,
        title: `Sign-Off ${decision === 'approved' ? 'Approved' : 'Rejected'}: ${projectName}`,
        relatedEntityType: 'signoff',
        relatedEntityId: signoff.id,
        idempotencyKey: `signoff_decision:${signoff.id}:${decision}:${coordinator.id}`,
        data: {
          signoffId: signoff.id,
          projectName,
          decision,
          deciderName: decider?.displayName || decider?.email || 'Business Owner',
          decidedAt: signoff.decidedAt || new Date(),
          comments,
          signoffUrl,
        },
      });
    }
  } catch (error) {
    logger.error('notifySignoffDecision failed (non-blocking)', {
      signoffId: signoff?.id,
      error: error.message,
    });
  }
}

/**
 * Sign-off withdrawn (ready → draft) because the checklist changed.
 */
async function notifySignoffCancelled({ signoffId, checklistId, reason }) {
  try {
    const { projectName } = await resolveChecklistAndBrd(checklistId);
    const projectId = await require('./projectAccess').projectIdForChecklist(checklistId);
    const owners = await resolveBusinessOwners({ projectId });
    for (const owner of owners) {
      await dispatchNotificationAndEmail({
        user: owner,
        type: EMAIL_TYPES.SIGNOFF_CANCELLED,
        title: `Sign-Off Withdrawn: ${projectName}`,
        relatedEntityType: 'signoff',
        relatedEntityId: signoffId,
        idempotencyKey: `signoff_cancelled:${signoffId}:${Date.now()}:${owner.id}`,
        data: { projectName, reason },
      });
    }
  } catch (error) {
    logger.error('notifySignoffCancelled failed (non-blocking)', { signoffId, error: error.message });
  }
}

module.exports = {
  resolveCoordinators,
  dispatchNotificationAndEmail,
  notifySignoffCancelled,
  resolveBusinessOwners,
  createNotification,
  getNotificationsByUser,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  resolveCoordinators,
  resolveBusinessOwners,
  dispatchNotificationAndEmail,
  notifyAssignment,
  notifyUpcomingDeadlineReminder,
  notifyFinalDayUrgentEscalation,
  notifyIssueReported,
  notifyJiraTicketCreated,
  notifyJiraCreationFailed,
  notifyIssueResolvedForRetesting,
  notifySignoffReady,
  notifySignoffDecision,
};
