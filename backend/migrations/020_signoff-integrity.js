/**
 * Migration 020: sign-off integrity + manual issue triage
 *
 * - issues.resolution_note: required note when a PM resolves an issue manually
 * - signoffs.cancelled_reason: why a ready sign-off was withdrawn
 * - at most one draft/ready sign-off per checklist (legacy duplicates are
 *   rejected, keeping the newest)
 */

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.addColumns('issues', { resolution_note: { type: 'text' } });
  pgm.addColumns('signoffs', { cancelled_reason: { type: 'text' } });

  pgm.sql(`
    UPDATE signoffs s SET status = 'rejected', cancelled_reason = 'deduplicated by migration 020'
    FROM (
      SELECT id, ROW_NUMBER() OVER (PARTITION BY checklist_id ORDER BY created_at DESC, id DESC) AS rn
      FROM signoffs WHERE status IN ('draft', 'ready')
    ) d
    WHERE s.id = d.id AND d.rn > 1;
  `);

  pgm.sql(`
    CREATE UNIQUE INDEX signoffs_one_open_per_checklist
    ON signoffs (checklist_id) WHERE status IN ('draft', 'ready');
  `);
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.sql('DROP INDEX IF EXISTS signoffs_one_open_per_checklist;');
  pgm.dropColumns('signoffs', ['cancelled_reason']);
  pgm.dropColumns('issues', ['resolution_note']);
};
