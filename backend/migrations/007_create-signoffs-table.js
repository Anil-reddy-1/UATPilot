/**
 * Migration 007: Create signoffs table
 *
 * AI-generated sign-off reports for completed UAT checklists,
 * requiring business_owner approval or rejection.
 *
 * ON DELETE reasoning:
 *   checklist_id → checklists.id: CASCADE
 *     A sign-off is for a specific checklist. If the checklist is deleted,
 *     the sign-off document is also meaningless.
 *   decided_by → users.id: SET NULL
 *     If the decision-maker leaves the org, keep the sign-off record
 *     (with its decision) but null out the decider FK. The decision
 *     itself (approved/rejected + timestamp) persists for audit.
 */

/** @type {import('node-pg-migrate').ColumnDefinitions | undefined} */
exports.shorthands = undefined;

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.createTable('signoffs', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    checklist_id: {
      type: 'uuid',
      notNull: true,
      references: 'checklists(id)',
      onDelete: 'CASCADE',
    },
    generated_by_model: { type: 'text', notNull: true },
    summary_text: { type: 'text', notNull: true },
    completion_stats: { type: 'jsonb', notNull: true }, // { complete: N, blocked: N, total: N }
    issue_stats: { type: 'jsonb', notNull: true },      // { open: N, resolved: N, closed: N }
    status: {
      type: 'signoff_status',
      notNull: true,
      default: 'draft',
    },
    decided_by: {
      type: 'uuid',
      references: 'users(id)',
      onDelete: 'SET NULL',
    },
    decided_at: { type: 'timestamptz' },        // nullable
    rejection_reason: { type: 'text' },          // nullable
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });

  // FK indexes
  pgm.createIndex('signoffs', 'checklist_id');
  pgm.createIndex('signoffs', 'decided_by');
  // Status is queried/filtered constantly
  pgm.createIndex('signoffs', 'status');
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.dropTable('signoffs');
};
