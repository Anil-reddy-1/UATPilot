/**
 * Jira webhook handling: maps a verified Jira event onto UATPilot issues.
 *
 * All events for one Jira issue are serialised with a Postgres advisory lock,
 * so duplicates and near-simultaneous status changes can't interleave:
 *   1. a delivery already handled (same X-Atlassian-Webhook-Identifier) → duplicate
 *   2. an event older than the newest one applied → stale
 *   3. otherwise apply it through issueService and record it — all before the
 *      lock is released, so a waiting copy sees it as done.
 */
const pool = require('../config/db');
const issueService = require('./issueService');
const webhookDeliveryModel = require('../models/webhookDeliveryModel');
const logger = require('../utils/logger');

const SOURCE = 'jira';
const HANDLED_EVENTS = ['jira:issue_updated', 'jira:issue_deleted'];

async function withIssueLock(issueKey, fn) {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(hashtext($1))', [`jira-webhook:${issueKey}`]);
    try {
      return await fn();
    } finally {
      await client.query('SELECT pg_advisory_unlock(hashtext($1))', [`jira-webhook:${issueKey}`]);
    }
  } finally {
    client.release();
  }
}

async function finish(outcome, ctx) {
  const recorded = await webhookDeliveryModel.record({ source: SOURCE, ...ctx, outcome });
  return { outcome: recorded ? outcome : 'duplicate', issueKey: ctx.issueKey };
}

/**
 * @param {object} payload - parsed Jira webhook body
 * @param {{ deliveryId?: string|null }} [opts]
 * @returns {Promise<{ outcome: 'processed'|'ignored'|'stale'|'duplicate', issueKey?: string }>}
 */
async function handle(payload, { deliveryId = null } = {}) {
  const event = (payload && payload.webhookEvent) || null;
  const issueKey = (payload && payload.issue && payload.issue.key) || null;
  const ctx = { deliveryId, event, issueKey };

  if (!HANDLED_EVENTS.includes(event) || !issueKey) {
    if (await webhookDeliveryModel.isDone(SOURCE, deliveryId)) return finish('duplicate', ctx);
    return finish('ignored', ctx);
  }

  return withIssueLock(issueKey, async () => {
    if (await webhookDeliveryModel.isDone(SOURCE, deliveryId)) return finish('duplicate', ctx);

    const { rows } = await pool.query(
      'SELECT id, jira_last_event_at FROM issues WHERE jira_issue_key = $1',
      [issueKey]
    );
    const issue = rows[0];
    if (!issue) return finish('ignored', ctx);

    const ts = Number(payload.timestamp);
    const eventTime = Number.isFinite(ts) && ts > 0 ? new Date(ts) : null;
    if (eventTime && issue.jira_last_event_at && eventTime <= new Date(issue.jira_last_event_at)) {
      return finish('stale', ctx);
    }

    if (event === 'jira:issue_deleted') {
      await issueService.markIssueDeletedInJira(issue.id);
    } else {
      const status = payload.issue.fields && payload.issue.fields.status;
      const category = status && status.statusCategory && status.statusCategory.key;
      if (!status || !status.name || !category) return finish('ignored', ctx);
      await issueService.syncIssueStatusFromJira(issue.id, status.name, category);
    }

    if (eventTime) {
      await pool.query(
        `UPDATE issues SET jira_last_event_at = GREATEST(COALESCE(jira_last_event_at, $1), $1) WHERE id = $2`,
        [eventTime, issue.id]
      );
    }
    logger.info('Jira webhook applied', { event, issueKey });
    return finish('processed', ctx);
  });
}

module.exports = { handle };
