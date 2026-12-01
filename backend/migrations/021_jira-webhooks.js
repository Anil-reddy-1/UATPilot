/**
 * Migration 021: Jira webhooks
 *
 * - issues.jira_last_event_at: timestamp of the newest Jira event applied, so
 *   out-of-order deliveries can't overwrite a newer status.
 * - webhook_deliveries: log of every delivery (for admins and dedupe).
 *   A Jira retry keeps the same X-Atlassian-Webhook-Identifier; only deliveries
 *   that were actually handled (processed/ignored/stale) block a repeat.
 */

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  // A ticket deleted in Jira keeps its UATPilot issue (open) but is marked so.
  pgm.addTypeValue('jira_sync_status', 'deleted', { ifNotExists: true });
  pgm.addColumns('issues', { jira_last_event_at: { type: 'timestamptz' } });

  pgm.createTable('webhook_deliveries', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    source: { type: 'text', notNull: true },
    delivery_id: { type: 'text' },
    event: { type: 'text' },
    issue_key: { type: 'text' },
    outcome: { type: 'text', notNull: true },
    error: { type: 'text' },
    received_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });
  pgm.sql(`
    CREATE UNIQUE INDEX webhook_deliveries_done_uniq
    ON webhook_deliveries (source, delivery_id)
    WHERE delivery_id IS NOT NULL AND outcome IN ('processed', 'ignored', 'stale');
  `);
  pgm.createIndex('webhook_deliveries', 'received_at');
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  // Postgres can't drop an enum value; 'deleted' stays on jira_sync_status.
  pgm.dropTable('webhook_deliveries');
  pgm.dropColumns('issues', ['jira_last_event_at']);
};
