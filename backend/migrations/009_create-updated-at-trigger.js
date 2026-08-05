/**
 * Migration 009: Create updated_at trigger
 *
 * Creates a reusable trigger function that auto-sets updated_at = NOW()
 * on every UPDATE, then attaches it to all tables that have an updated_at column.
 *
 * Tables with updated_at: users, brds, checklists, checklist_items, issues, signoffs
 * Tables WITHOUT updated_at: audit_logs (append-only)
 */

/** @type {import('node-pg-migrate').ColumnDefinitions | undefined} */
exports.shorthands = undefined;

const TABLES_WITH_UPDATED_AT = [
  'users',
  'brds',
  'checklists',
  'checklist_items',
  'issues',
  'signoffs',
];

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  // Create the trigger function
  pgm.sql(`
    CREATE OR REPLACE FUNCTION trigger_set_updated_at()
    RETURNS TRIGGER AS $$
    BEGIN
      NEW.updated_at = CURRENT_TIMESTAMP;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `);

  // Attach trigger to each table
  for (const table of TABLES_WITH_UPDATED_AT) {
    pgm.sql(`
      DROP TRIGGER IF EXISTS set_updated_at ON ${table};
      CREATE TRIGGER set_updated_at
        BEFORE UPDATE ON ${table}
        FOR EACH ROW
        EXECUTE FUNCTION trigger_set_updated_at();
    `);
  }
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  // Drop triggers from all tables
  for (const table of TABLES_WITH_UPDATED_AT) {
    pgm.sql(`DROP TRIGGER IF EXISTS set_updated_at ON ${table};`);
  }

  // Drop the trigger function
  pgm.sql('DROP FUNCTION IF EXISTS trigger_set_updated_at();');
};
