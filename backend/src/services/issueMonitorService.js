/**
 * Issue Resolution Monitoring Service (FR-008)
 * Polls Jira for issue status updates and syncs with local database
 * 
 * APPROACH: Polling (Option B)
 * RATIONALE: More portable than webhooks - no inbound network requirement,
 * no need for public endpoint, works regardless of Jira hosting setup.
 * Suitable for organizations where we don't control Jira infrastructure.
 * 
 * Polling interval: 10 minutes (configurable via JIRA_POLL_INTERVAL_MS)
 */

const issueModel = require('../models/issueModel');
const issueService = require('./issueService');
const jiraService = require('./jiraService');
const logger = require('../utils/logger');
const config = require('../config/env');

// Worker state
let pollInterval = null;
let retryInterval = null;
const RETRY_INTERVAL_MS = 30 * 60 * 1000; // retry failed Jira creations every 30 min
let isRunning = false;

// Default poll interval: 10 minutes
// Webhooks deliver changes live; this poll only reconciles anything missed.
const POLL_INTERVAL_MS = config.jira?.pollIntervalMs || 6 * 60 * 60 * 1000;

/**
 * Poll Jira for issue status updates
 * Fetches all issues that need sync and updates their status
 */
async function pollJiraForStatusUpdates() {
  try {
    const pruned = await require("../models/webhookDeliveryModel").pruneOlderThan(30);
    if (pruned > 0) logger.info("Pruned old webhook deliveries", { pruned });
  } catch (error) {
    logger.warn("Pruning webhook deliveries failed", { error: error.message });
  }

  if (!config.jira?.baseUrl || !config.jira?.apiEmail || !config.jira?.apiToken) {
    logger.debug('Jira not configured, skipping issue status poll');
    return;
  }

  try {
    logger.info('Starting Jira issue status poll');

    // Get all issues that need status sync
    // Only includes issues with Jira keys that aren't already resolved/closed
    const issuesToSync = await issueModel.findIssuesNeedingSync();

    if (issuesToSync.length === 0) {
      logger.debug('No issues need Jira status sync');
      return;
    }

    logger.info('Found issues needing status sync', {
      count: issuesToSync.length,
    });

    // Extract Jira issue keys for bulk fetch
    const jiraKeys = issuesToSync
      .filter(issue => issue.jiraIssueKey)
      .map(issue => issue.jiraIssueKey);

    if (jiraKeys.length === 0) {
      logger.debug('No Jira issue keys to sync');
      return;
    }

    // Fetch statuses from Jira in bulk (more efficient than individual calls)
    let jiraStatusMap;
    try {
      jiraStatusMap = await jiraService.getJiraIssueStatusBulk(jiraKeys);
    } catch (jiraError) {
      logger.error('Failed to fetch Jira statuses in bulk', {
        error: jiraError.message,
        issueCount: jiraKeys.length,
      });
      return; // Don't fail the whole poll, just skip this iteration
    }

    // Update each issue with its new status
    let syncedCount = 0;
    let errorCount = 0;

    for (const issue of issuesToSync) {
      if (!issue.jiraIssueKey) {
        continue;
      }

      const jiraStatus = jiraStatusMap[issue.jiraIssueKey];

      if (!jiraStatus) {
        logger.warn('Jira issue not found in bulk fetch results', {
          issueId: issue.id,
          jiraIssueKey: issue.jiraIssueKey,
        });
        continue;
      }

      try {
        // Sync the status using the service layer
        await issueService.syncIssueStatusFromJira(
          issue.id,
          jiraStatus.status,
          jiraStatus.statusCategory
        );
        syncedCount++;
      } catch (syncError) {
        logger.error('Failed to sync individual issue status', {
          issueId: issue.id,
          jiraIssueKey: issue.jiraIssueKey,
          error: syncError.message,
        });
        errorCount++;
      }
    }

    logger.info('Jira issue status poll completed', {
      total: issuesToSync.length,
      synced: syncedCount,
      errors: errorCount,
    });
  } catch (error) {
    logger.error('Jira issue status poll failed', {
      error: error.message,
      stack: error.stack,
    });
  }
}

/**
 * Retry Jira creation for issues whose initial sync failed.
 */
async function retryFailedSyncs() {
  if (!config.jira?.baseUrl || !config.jira?.apiEmail || !config.jira?.apiToken) return;
  try {
    const result = await issueService.retryFailedJiraSyncs();
    if (result.total > 0) logger.info('Retried failed Jira syncs', result);
  } catch (error) {
    logger.error('Retrying failed Jira syncs failed', { error: error.message });
  }
}

/**
 * Start the issue monitoring worker
 * Runs in background, polls Jira every POLL_INTERVAL_MS
 */
function startIssueMonitor() {
  if (isRunning) {
    logger.warn('Issue monitor already running');
    return;
  }

  logger.info('Starting Jira issue monitor', {
    pollIntervalMs: POLL_INTERVAL_MS,
    pollIntervalMinutes: Math.round(POLL_INTERVAL_MS / 60000),
  });

  // Run initial poll immediately (with slight delay to allow app initialization)
  setTimeout(() => {
    pollJiraForStatusUpdates();
  }, 5000); // 5 second delay

  // Set up recurring poll
  pollInterval = setInterval(() => {
    pollJiraForStatusUpdates();
  }, POLL_INTERVAL_MS);

  retryInterval = setInterval(() => {
    retryFailedSyncs();
  }, RETRY_INTERVAL_MS);

  isRunning = true;

  logger.info('Jira issue monitor started successfully');
}

/**
 * Stop the issue monitoring worker
 * Called during graceful shutdown
 */
function stopIssueMonitor() {
  if (!isRunning) {
    logger.debug('Issue monitor not running');
    return;
  }

  logger.info('Stopping Jira issue monitor');

  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
  if (retryInterval) {
    clearInterval(retryInterval);
    retryInterval = null;
  }

  isRunning = false;

  logger.info('Jira issue monitor stopped');
}

/**
 * Get monitor status
 * Used for health checks and debugging
 * 
 * @returns {Object} Monitor status information
 */
function getMonitorStatus() {
  return {
    isRunning,
    pollIntervalMs: POLL_INTERVAL_MS,
    pollIntervalMinutes: Math.round(POLL_INTERVAL_MS / 60000),
    jiraConfigured: !!(config.jira?.baseUrl && config.jira?.apiEmail && config.jira?.apiToken),
  };
}

/**
 * Trigger an immediate poll (manual trigger)
 * Useful for testing or manual sync operations
 * 
 * @returns {Promise<void>}
 */
async function triggerManualPoll() {
  logger.info('Manual Jira status poll triggered');
  await pollJiraForStatusUpdates();
}

module.exports = {
  startIssueMonitor,
  stopIssueMonitor,
  getMonitorStatus,
  triggerManualPoll,
  pollJiraForStatusUpdates, // Exported for testing
  retryFailedSyncs,
};
