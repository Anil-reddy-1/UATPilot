/**
 * Migration: Add reminded_at column to checklist_items
 * Purpose: Track last reminder sent time to prevent spam (one reminder per 24h window)
 * Part of FR-005: Reminder Engine
 */

exports.up = async function (pool) {
  await pool.query(`
    ALTER TABLE checklist_items
    ADD COLUMN reminded_at TIMESTAMPTZ NULL;
  `);

  await pool.query(`
    COMMENT ON COLUMN checklist_items.reminded_at IS 
    'Timestamp of last reminder email sent for this item. Used to prevent spam (max 1 reminder per 24h).';
  `);

  console.log('✓ Added reminded_at column to checklist_items table');
};

exports.down = async function (pool) {
  await pool.query(`
    ALTER TABLE checklist_items
    DROP COLUMN IF EXISTS reminded_at;
  `);

  console.log('✓ Removed reminded_at column from checklist_items table');
};
