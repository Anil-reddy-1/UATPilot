/**
 * Reminder Worker Service
 * Background worker that polls Redis ZSET for due reminders and sends emails via Brevo
 * Part of FR-005: Reminder Engine
 * 
 * Architecture Decision:
 * Using simple setInterval loop inside the backend process rather than separate job queue
 * (like BullMQ) because:
 * - Reminder frequency is low (every 5 minutes)
 * - No complex job dependencies or priority queues needed
 * - Simpler deployment (no additional infrastructure)
 * - Redis ZSET provides sufficient scheduling capability
 * - Can migrate to BullMQ later if scaling requirements change
 */

const pool = require('../config/db');
const redisService = require('./redisService');
const brevoService = require('./brevoService');
const auditLogModel = require('../models/auditLogModel');
const logger = require('../utils/logger');
const config = require('../config/env');

// Worker configuration
const WORKER_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const REMINDER_WINDOW_HOURS = 24; // Send reminders for items due within 24 hours
const REMINDER_COOLDOWN_HOURS = 24; // Only send one reminder per 24 hours per item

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
 * Check if item should receive a reminder
 * Skip if already completed, blocked, or reminded recently
 * 
 * @param {Object} item - Checklist item from database
 * @returns {Object} { shouldRemind: boolean, reason?: string }
 */
function shouldSendReminder(item) {
  // Skip if completed or blocked
  if (item.status === 'completed') {
    return { shouldRemind: false, reason: 'already_completed' };
  }

  if (item.status === 'blocked' || item.status === 'issue_raised') {
    return { shouldRemind: false, reason: 'blocked_or_issue_raised' };
  }

  // Skip if not assigned
  if (!item.assigned_to) {
    return { shouldRemind: false, reason: 'not_assigned' };
  }

  // Skip if reminded within cooldown period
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
 * Process a single reminder: fetch item details, validate, send email, update reminded_at
 * 
 * @param {Object} reminder - { checklistItemId, dueAt }
 * @returns {Promise<Object>} { success: boolean, action: string, error?: string }
 */
async function processReminder(reminder) {
  const { checklistItemId, dueAt } = reminder;

  try {
    // Fetch full item details from Postgres with checklist and user info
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
        u.email as assignee_email,
        u.display_name as assignee_name
      FROM checklist_items ci
      JOIN checklists c ON ci.checklist_id = c.id
      LEFT JOIN users u ON ci.assigned_to = u.id
      WHERE ci.id = $1;
    `;

    const result = await pool.query(query, [checklistItemId]);
    const item = result.rows[0];

    if (!item) {
      logger.warn('Reminder: Item not found in database, removing from queue', {
        checklistItemId,
      });
      await redisService.cancelReminder(checklistItemId);
      return { success: false, action: 'removed', error: 'item_not_found' };
    }

    // Check if reminder should be sent
    const reminderCheck = shouldSendReminder(item);
    if (!reminderCheck.shouldRemind) {
      logger.debug('Reminder: Skipping item', {
        checklistItemId,
        reason: reminderCheck.reason,
        status: item.status,
        hoursSinceLastReminder: reminderCheck.hoursSinceLastReminder,
      });

      // Remove from queue if completed/blocked (no future reminders needed)
      if (['completed', 'blocked', 'issue_raised'].includes(item.status)) {
        await redisService.cancelReminder(checklistItemId);
        return { success: false, action: 'removed', reason: reminderCheck.reason };
      }

      return { success: false, action: 'skipped', reason: reminderCheck.reason };
    }

    // Construct checklist URL
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    const checklistUrl = `${frontendUrl}/dashboard?checklist=${item.checklist_id}`;

    // Send email via Brevo
    await brevoService.sendReminderEmail({
      to: item.assignee_email,
      toName: item.assignee_name || item.assignee_email,
      itemDescription: item.description,
      releaseName: item.release_name,
      dueAt: item.due_at,
      checklistUrl,
    });

    // Clear failure count on successful send
    await redisService.clearReminderFailureCount(checklistItemId);

    // Update reminded_at timestamp in Postgres
    const updateQuery = `
      UPDATE checklist_items
      SET reminded_at = CURRENT_TIMESTAMP
      WHERE id = $1;
    `;
    await pool.query(updateQuery, [checklistItemId]);

    // Create audit log entry
    await auditLogModel.createAuditLog({
      actorId: null, // System action
      action: 'reminder.sent',
      entityType: 'checklist_item',
      entityId: checklistItemId,
      metadata: {
        recipient_email: item.assignee_email,
        release_name: item.release_name,
        due_at: item.due_at,
        status: item.status,
      },
    });

    logger.info('Reminder: Email sent successfully', {
      checklistItemId,
      recipientEmail: item.assignee_email,
      releaseName: item.release_name,
    });

    return { success: true, action: 'sent' };
  } catch (error) {
    // Error handling with max-retry tracking
    logger.error('Reminder: Failed to process', {
      checklistItemId,
      error: error.message,
      stack: error.stack,
    });

    // Increment failure count in Redis
    const failureCount = await redisService.incrementReminderFailureCount(checklistItemId);

    // After 5 consecutive failures, log audit entry for admin visibility
    if (failureCount >= 5) {
      logger.error('Reminder: Maximum retry attempts reached', {
        checklistItemId,
        failureCount,
      });

      // Create audit log entry for repeated failures (FR-011 + error resilience)
      try {
        await auditLogModel.createAuditLog({
          actorId: null, // System action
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

        logger.warn('Reminder: Audit log created for repeated failures', {
          checklistItemId,
          failureCount,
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
 * Main worker loop: fetch due reminders from Redis and process them
 * Runs every 5 minutes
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

    // Check if Redis is available
    if (!redisService.isRedisAvailable()) {
      logger.warn('Reminder worker: Redis unavailable, skipping cycle');
      return;
    }

    // Fetch reminders due within next 24 hours
    const reminderWindowSeconds = Math.floor(Date.now() / 1000) + REMINDER_WINDOW_HOURS * 60 * 60;
    const dueReminders = await redisService.getDueReminders(reminderWindowSeconds, 100);

    if (dueReminders.length === 0) {
      logger.info('Reminder worker: No due reminders found');
      return;
    }

    logger.info('Reminder worker: Processing reminders', {
      count: dueReminders.length,
    });

    // Process each reminder
    let sent = 0;
    let skipped = 0;
    let errors = 0;

    for (const reminder of dueReminders) {
      const result = await processReminder(reminder);

      if (result.success) {
        sent++;
        stats.totalSent++;
      } else if (result.action === 'skipped') {
        skipped++;
        stats.totalSkipped++;
      } else if (result.action === 'error') {
        errors++;
        stats.totalErrors++;
      }

      stats.totalProcessed++;
    }

    const duration = Date.now() - startTime;
    logger.info('Reminder worker: Cycle completed', {
      total: dueReminders.length,
      sent,
      skipped,
      errors,
      durationMs: duration,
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

/**
 * Start the reminder worker background loop
 * Runs every 5 minutes
 */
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

  // Run immediately on start
  runReminderWorker();

  // Schedule recurring runs
  workerInterval = setInterval(runReminderWorker, WORKER_INTERVAL_MS);

  logger.info('Reminder worker: Started successfully');
}

/**
 * Stop the reminder worker background loop
 * Used for graceful shutdown
 */
function stopReminderWorker() {
  if (workerInterval) {
    clearInterval(workerInterval);
    workerInterval = null;
    logger.info('Reminder worker: Stopped successfully');
  }
}

/**
 * Get worker status and statistics
 * Used for monitoring/debugging
 * 
 * @returns {Object} Worker status
 */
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
};
