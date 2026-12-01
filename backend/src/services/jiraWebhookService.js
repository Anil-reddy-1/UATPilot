/**
 * Jira webhook handling: maps a verified Jira event onto UATPilot issues.
 *
 * - Only issues UATPilot created (matched by Jira key) are touched.
 * - Events older than the newest one already applied are ignored ("stale"),
 *   because Jira may deliver out of order.
 * - Status changes go through issueService so resolution, reopen and retest
 *   rules are the same as for the reconciliation poll.
 */
const pool = require('../config/db');
const issueService = require('./issueService');
const logger = require('../utils/logger');

const HANDLED_EVENTS = ['jira:issue_updated', 'jira:issue_deleted'];

async function findIssueByKey(key) {
  const { rows } = await pool.query(
    'SELECT id, jira_last_event_at FROM issues WHERE jira_issue_key = $1',
    [key]
  );
  return rows[0] || null;
}

/**
 * @param {object} payload - parsed Jira webhook body
 * @returns {Promise<{ outcome: 'processed'|'ignored'|'stale', issueKey?: string }>}
 */
async function handle(payload) {
  const event = payload && payload.webhookEvent;
  const key = payload && payload.issue && payload.issue.key;
  if (!HANDLED_EVENTS.includes(event) || !key) return { outcome: 'ignored', issueKey: key };

  const issue = await findIssueByKey(key);
  if (!issue) return { outcome: 'ignored', issueKey: key };

  const eventTime = Number.isFinite(Number(payload.timestamp)) ? new Date(Number(payload.timestamp)) : new Date();
  if (issue.jira_last_event_at && eventTime <= new Date(issue.jira_last_event_at)) {
    return { outcome: 'stale', issueKey: key };
  }

  if (event === 'jira:issue_deleted') {
    await issueService.markIssueDeletedInJira(issue.id);
  } else {
    const status = payload.issue.fields && payload.issue.fields.status;
    const category = status && status.statusCategory && status.statusCategory.key;
    if (!status || !status.name || !category) return { outcome: 'ignored', issueKey: key };
    await issueService.syncIssueStatusFromJira(issue.id, status.name, category);
  }

  await pool.query('UPDATE issues SET jira_last_event_at = $1 WHERE id = $2', [eventTime, issue.id]);
  logger.info('Jira webhook applied', { event, issueKey: key });
  return { outcome: 'processed', issueKey: key };
}

module.exports = { handle };
