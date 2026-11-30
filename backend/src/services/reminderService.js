/**
 * Reminder Worker Service (FR-005 + Workflows C & D)
 * - Scans PostgreSQL for Not Started (`pending`) items at:
 *   - C: <= 2 days before deadline (`upcoming_2d`) -> Business User
 *   - D: Final day of deadline (`final_day`) -> Business User + Coordinator escalation
 * - Also processes legacy Redis ZSET reminders idempotently
 * - Drains the Redis email retry queue for failed Brevo deliveries
 */

const pool = require('../config/db');
const redisService = require('./redisService');
const notificationService = require('./notificationService');
const emailService = require('./emailService');
const auditLogModel = require('../models/auditLogModel');
const logger = require('../utils/logger');

// Worker configuration
const WORKER_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const REMINDER_WINDOW_HOURS = 48; // 2-day lookahead window
const REMINDER_COOLDOWN_HOURS = 24;

// Worker state
let workerInterval = null;
let isRunning = false;
let lastRunTimestamp = null;
let stats = {
  totalProcessed: 0,
  totalSent: 0,
  totalSkipped: 0,
  totalErrors: 0,
};

/**
 * Determine whether an item falls under Workflow D (final_day) or Workflow C (upcoming_2d).
 *
 * @param {Date|string} dueAt
 * @param {Date} [now=new Date()]
 * @returns {'final_day'|'upcoming_2d'|null}
 */
function classifyDeadlineThreshold(dueAt, now = new Date()) {
  if (!dueAt) return null;
  const dueDate = new Date(dueAt);
  if (Number.isNaN(dueDate.getTime())) return null;

  const diffMs = dueDate.getTime() - now.getTime();
  const diffHours = diffMs / (1000 * 60 * 60);
  const dueDateYmd = dueDate.toISOString().slice(0, 10);
  const todayYmd = now.toISOString().slice(0, 10);

  // Past-due from an earlier day is no longer in the active window
  if (dueDateYmd < todayYmd && diffHours < 0) {
    return null;
  }

  // Workflow D: On the final day (same UTC date or <= 24h remaining)
  if (dueDateYmd === todayYmd || (diffHours >= 0 && diffHours <= 24)) {
    return 'final_day';
  }

  // Workflow C: 2 days away or less (> 24h and <= 48h)
  if (diffHours > 24 && diffHours <= 48) {
    return 'upcoming_2d';
  }

  return null;
}

/**
 * Check if item should receive a reminder.
 * Per Rules C & D: ONLY items with status 'pending' (Not Started) are eligible.
 */
function shouldSendReminder(item) {
  if (item.status !== 'pending') {
    return {
      shouldRemind: false,
      reason: `status_${item.status}`,
    };
  }

  if (!item.assigned_to) {
    return { shouldRemind: false, reason: 'not_assigned' };
  }

  if (item.reminded_at) {
    const hoursSinceLastReminder =
      (Date.now() - new Date(item.reminded_at).getTime()) / (1000 * 60 * 60);

    if (hoursSinceLastReminder < REMINDER_COOLDOWN_HOURS) {
      return {
        shouldRemind: false,
        reason: 'recently_reminded',
        hoursSinceLastReminder: Math.round(hoursSinceLastReminder * 10) / 10,
      };
    }
  }

  return { shouldRemind: true };
}

/**
 * Scan PostgreSQL for Not Started (`pending`) items matching 2-day (C) or final-day (D)
 * thresholds, group per (checklist, assignee, threshold, dueDate), and send idempotent notifications.
 */
async function scanAndSendThresholdReminders(now = new Date()) {
  const summary = {
    upcomingSent: 0,
    finalDaySent: 0,
    skippedDuplicates: 0,
    errors: 0,
  };

  const query = `
    SELECT
      ci.id,
      ci.checklist_id,
      ci.description,
      ci.status,
      ci.assigned_to,
      ci.due_at,
      c.release_name,
      c.brd_id,
      b.title AS brd_title,
      b.uploaded_by AS brd_uploaded_by,
      u.email AS assignee_email,
      u.display_name AS assignee_name
    FROM checklist_items ci
    JOIN checklists c ON ci.checklist_id = c.id
    LEFT JOIN brds b ON c.brd_id = b.id
    JOIN users u ON ci.assigned_to = u.id
    WHERE ci.status = 'pending'
      AND ci.assigned_to IS NOT NULL
      AND ci.due_at IS NOT NULL
      AND ci.due_at >= date_trunc('day', $1::timestamptz)
      AND ci.due_at <= ($1::timestamptz + INTERVAL '48 hours');
  `;

  const result = await pool.query(query, [now.toISOString()]);
  const rows = result.rows;

  if (!rows || rows.length === 0) {
    return summary;
  }

  // Group by (threshold, checklist_id, assigned_to, dueDateYmd)
  const groups = new Map();

  for (const row of rows) {
    const threshold = classifyDeadlineThreshold(row.due_at, now);
    if (!threshold) continue;

    const dueDateYmd = new Date(row.due_at).toISOString().slice(0, 10);
    const key = `${threshold}:${row.checklist_id}:${row.assigned_to}:${dueDateYmd}`;

    if (!groups.has(key)) {
      groups.set(key, {
        threshold,
        dueDateYmd,
        thresholdKey: `reminder:${key}`,
        checklistId: row.checklist_id,
        projectName: row.brd_title || row.release_name,
        checklistName: row.release_name,
        brdUploadedBy: row.brd_uploaded_by,
        dueAt: row.due_at,
        assignee: {
          id: row.assigned_to,
          email: row.assignee_email,
          displayName: row.assignee_name,
        },
        items: [],
      });
    }

    const group = groups.get(key);
    group.items.push(row);
    // Use earliest due_at in the group
    if (new Date(row.due_at) < new Date(group.dueAt)) {
      group.dueAt = row.due_at;
    }
  }

  for (const group of groups.values()) {
    try {
      if (group.threshold === 'upcoming_2d') {
        const res = await notificationService.notifyUpcomingDeadlineReminder({
          assignee: group.assignee,
          checklistId: group.checklistId,
          projectName: group.projectName,
          checklistName: group.checklistName,
          pendingCount: group.items.length,
          dueAt: group.dueAt,
          thresholdKey: group.thresholdKey,
        });

        if (res?.duplicate || res?.skipped) {
          summary.skippedDuplicates++;
        } else if (res?.emailResult?.success || res?.notification) {
          summary.upcomingSent++;
          await auditLogModel.createAuditLog({
            actorId: null,
            action: 'reminder.sent',
            entityType: 'checklist',
            entityId: group.checklistId,
            metadata: {
              threshold: 'upcoming_2d',
              recipient_email: group.assignee.email,
              pending_count: group.items.length,
              due_at: group.dueAt,
            },
          });
        }
      } else if (group.threshold === 'final_day') {
        const res = await notificationService.notifyFinalDayUrgentEscalation({
          assignee: group.assignee,
          brdUploadedBy: group.brdUploadedBy,
          checklistId: group.checklistId,
          projectName: group.projectName,
          untouchedCount: group.items.length,
          dueAt: group.dueAt,
          thresholdKey: group.thresholdKey,
        });

        if (res?.userRes?.duplicate) {
          summary.skippedDuplicates++;
        } else {
          summary.finalDaySent++;
          await auditLogModel.createAuditLog({
            actorId: null,
            action: 'reminder.urgent_escalation_sent',
            entityType: 'checklist',
            entityId: group.checklistId,
            metadata: {
              threshold: 'final_day',
              recipient_email: group.assignee.email,
              untouched_count: group.items.length,
              due_at: group.dueAt,
            },
          });
        }
      }
    } catch (err) {
      summary.errors++;
      logger.error('Failed to process threshold reminder group', {
        thresholdKey: group.thresholdKey,
        error: err.message,
      });
    }
  }

  return summary;
}

/**
 * Process a single Redis ZSET reminder idempotently.
 */
async function processReminder(reminder) {
  const { checklistItemId } = reminder;
  let item = null;

  try {
    const query = `
      SELECT 
        ci.id,
        ci.checklist_id,
        ci.description,
        ci.status,
        ci.assigned_to,
        ci.due_at,
        ci.reminded_at,
        c.release_name,
        c.brd_id,
        b.title AS brd_title,
        b.uploaded_by AS brd_uploaded_by,
        u.email as assignee_email,
        u.display_name as assignee_name
      FROM checklist_items ci
      JOIN checklists c ON ci.checklist_id = c.id
      LEFT JOIN brds b ON c.brd_id = b.id
      LEFT JOIN users u ON ci.assigned_to = u.id
      WHERE ci.id = $1;
    `;

    const result = await pool.query(query, [checklistItemId]);
    item = result.rows[0];

    if (!item) {
      logger.warn('Reminder: Item not found in database, removing from queue', { checklistItemId });
      await redisService.cancelReminder(checklistItemId);
      return { success: false, action: 'removed', error: 'item_not_found' };
    }

    const reminderCheck = shouldSendReminder(item);
    if (!reminderCheck.shouldRemind) {
      if (['completed', 'blocked', 'issue_raised'].includes(item.status)) {
        await redisService.cancelReminder(checklistItemId);
        return { success: false, action: 'removed', reason: reminderCheck.reason };
      }
      return { success: false, action: 'skipped', reason: reminderCheck.reason };
    }

    const threshold = classifyDeadlineThreshold(item.due_at);
    if (!threshold) {
      return { success: false, action: 'skipped', reason: 'outside_threshold_window' };
    }

    const dueDateYmd = new Date(item.due_at).toISOString().slice(0, 10);
    const thresholdKey = `reminder:${threshold}:${item.checklist_id}:${item.assigned_to}:${dueDateYmd}`;
    const assignee = {
      id: item.assigned_to,
      email: item.assignee_email,
      displayName: item.assignee_name || item.assignee_email,
    };

    if (threshold === 'final_day') {
      const res = await notificationService.notifyFinalDayUrgentEscalation({
        assignee,
        brdUploadedBy: item.brd_uploaded_by,
        checklistId: item.checklist_id,
        projectName: item.brd_title || item.release_name,
        untouchedCount: 1,
        dueAt: item.due_at,
        thresholdKey,
      });
      if (res?.userRes?.duplicate) {
        return { success: false, action: 'skipped', reason: 'duplicate_threshold' };
      }
    } else {
      const res = await notificationService.notifyUpcomingDeadlineReminder({
        assignee,
        checklistId: item.checklist_id,
        projectName: item.brd_title || item.release_name,
        checklistName: item.release_name,
        pendingCount: 1,
        dueAt: item.due_at,
        thresholdKey,
      });
      if (res?.duplicate) {
        return { success: false, action: 'skipped', reason: 'duplicate_threshold' };
      }
    }

    await redisService.clearReminderFailureCount(checklistItemId);
    await pool.query('UPDATE checklist_items SET reminded_at = CURRENT_TIMESTAMP WHERE id = $1;', [
      checklistItemId,
    ]);

    return { success: true, action: 'sent' };
  } catch (error) {
    logger.error('Reminder: Failed to process', {
      checklistItemId,
      error: error.message,
    });

    const failureCount = await redisService.incrementReminderFailureCount(checklistItemId);
    if (failureCount >= 5) {
      try {
        await auditLogModel.createAuditLog({
          actorId: null,
          action: 'reminder.failed_repeatedly',
          entityType: 'checklist_item',
          entityId: checklistItemId,
          metadata: {
            failure_count: failureCount,
            last_error: error.message,
            assignee_email: item?.assignee_email || 'unknown',
            release_name: item?.release_name || 'unknown',
          },
        });
      } catch (auditError) {
        logger.error('Reminder: Failed to create audit log for repeated failures', {
          checklistItemId,
          error: auditError.message,
        });
      }
    }

    return { success: false, action: 'error', error: error.message, failureCount };
  }
}

/**
 * Main worker loop:
 * 1. Scans PostgreSQL for 2-day (C) and final-day (D) pending reminders
 * 2. Processes Redis ZSET due reminders (idempotently)
 * 3. Drains Redis email retry queue
 */
async function runReminderWorker() {
  if (isRunning) {
    logger.debug('Reminder worker already running, skipping this cycle');
    return;
  }

  isRunning = true;
  const startTime = Date.now();

  try {
    logger.info('Reminder worker: Starting cycle');

    // 1. PostgreSQL threshold scan (Workflows C & D)
    const thresholdSummary = await scanAndSendThresholdReminders();
    stats.totalSent += thresholdSummary.upcomingSent + thresholdSummary.finalDaySent;
    stats.totalSkipped += thresholdSummary.skippedDuplicates;
    stats.totalErrors += thresholdSummary.errors;

    // 2. Redis ZSET reminders (if Redis available)
    if (redisService.isRedisAvailable()) {
      const reminderWindowSeconds =
        Math.floor(Date.now() / 1000) + REMINDER_WINDOW_HOURS * 60 * 60;
      const dueReminders = await redisService.getDueReminders(reminderWindowSeconds, 100);

      for (const reminder of dueReminders) {
        const result = await processReminder(reminder);
        if (result.success) {
          stats.totalSent++;
        } else if (result.action === 'skipped') {
          stats.totalSkipped++;
        } else if (result.action === 'error') {
          stats.totalErrors++;
        }
        stats.totalProcessed++;
      }

      // 3. Process queued email retries
      await emailService.processEmailRetryQueue();
    }

    logger.info('Reminder worker: Cycle completed', {
      thresholdSummary,
      durationMs: Date.now() - startTime,
    });
  } catch (error) {
    logger.error('Reminder worker: Unexpected error in cycle', {
      error: error.message,
      stack: error.stack,
    });
  } finally {
    isRunning = false;
    lastRunTimestamp = Date.now();
  }
}

function startReminderWorker() {
  if (workerInterval) {
    logger.warn('Reminder worker: Already running, skipping start');
    return;
  }

  logger.info('Reminder worker: Starting background loop', {
    intervalMinutes: WORKER_INTERVAL_MS / 60000,
    reminderWindowHours: REMINDER_WINDOW_HOURS,
    cooldownHours: REMINDER_COOLDOWN_HOURS,
  });

  runReminderWorker();
  workerInterval = setInterval(runReminderWorker, WORKER_INTERVAL_MS);
  logger.info('Reminder worker: Started successfully');
}

function stopReminderWorker() {
  if (workerInterval) {
    clearInterval(workerInterval);
    workerInterval = null;
    logger.info('Reminder worker: Stopped successfully');
  }
}

function getWorkerStatus() {
  return {
    isRunning,
    lastRunTimestamp: lastRunTimestamp ? new Date(lastRunTimestamp).toISOString() : null,
    stats: { ...stats },
    config: {
      intervalMinutes: WORKER_INTERVAL_MS / 60000,
      reminderWindowHours: REMINDER_WINDOW_HOURS,
      cooldownHours: REMINDER_COOLDOWN_HOURS,
    },
  };
}

module.exports = {
  startReminderWorker,
  stopReminderWorker,
  runReminderWorker,
  getWorkerStatus,
  processReminder,
  shouldSendReminder,
  classifyDeadlineThreshold,
  scanAndSendThresholdReminders,
};
