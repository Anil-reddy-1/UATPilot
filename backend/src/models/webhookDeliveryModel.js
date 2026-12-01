/**
 * Webhook delivery log (Jira). Used for dedupe and the admin status panel.
 */
const pool = require('../config/db');

const DONE_OUTCOMES = ['processed', 'ignored', 'stale'];

/** True when this delivery id was already handled (a retry of a failure is not "done"). */
async function isDone(source, deliveryId) {
  if (!deliveryId) return false;
  const { rows } = await pool.query(
    `SELECT 1 FROM webhook_deliveries WHERE source = $1 AND delivery_id = $2 AND outcome = ANY($3::text[]) LIMIT 1`,
    [source, deliveryId, DONE_OUTCOMES]
  );
  return rows.length > 0;
}

/**
 * Record a delivery. Returns false if a concurrent request already recorded the
 * same delivery as done (unique index), so the caller can report "duplicate".
 */
async function record({ source, deliveryId = null, event = null, issueKey = null, outcome, error = null }) {
  try {
    await pool.query(
      `INSERT INTO webhook_deliveries (source, delivery_id, event, issue_key, outcome, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [source, deliveryId, event, issueKey, outcome, error ? String(error).slice(0, 1000) : null]
    );
    return true;
  } catch (err) {
    if (err.code === '23505') return false;
    throw err;
  }
}

async function pruneOlderThan(days) {
  const { rowCount } = await pool.query(
    `DELETE FROM webhook_deliveries WHERE received_at < now() - ($1 || ' days')::interval`,
    [String(days)]
  );
  return rowCount;
}

async function summary(source) {
  const last = await pool.query(
    `SELECT event, issue_key, outcome, received_at FROM webhook_deliveries
     WHERE source = $1 ORDER BY received_at DESC LIMIT 1`,
    [source]
  );
  const counts = await pool.query(
    `SELECT outcome, count(*)::int AS n FROM webhook_deliveries
     WHERE source = $1 AND received_at > now() - interval '24 hours'
     GROUP BY outcome`,
    [source]
  );
  const last24h = { processed: 0, ignored: 0, stale: 0, duplicate: 0, rejected: 0, failed: 0 };
  for (const row of counts.rows) last24h[row.outcome] = row.n;
  const l = last.rows[0];
  return {
    lastDelivery: l ? { event: l.event, issueKey: l.issue_key, outcome: l.outcome, receivedAt: l.received_at } : null,
    last24h,
  };
}

module.exports = { isDone, record, pruneOlderThan, summary };
