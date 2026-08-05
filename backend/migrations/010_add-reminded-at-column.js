/**
 * Migration: Add reminded_at column to checklist_items
 * Purpose: Track last reminder sent time to prevent spam (one reminder per 24h window)
 * Part of FR-005: Reminder Engine
 */

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE checklist_items
    ADD COLUMN reminded_at TIMESTAMPTZ NULL;
  `);

  pgm.sql(`
    COMMENT ON COLUMN checklist_items.reminded_at IS 
    'Timestamp of last reminder email sent for this item. Used to prevent spam (max 1 reminder per 24h).';
  `);
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE checklist_items
    DROP COLUMN IF EXISTS reminded_at;
  `);
};
