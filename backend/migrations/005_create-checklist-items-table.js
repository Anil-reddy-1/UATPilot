/**
 * Migration 005: Create checklist_items table
 *
 * Individual test items within a checklist, assignable to business users.
 *
 * ON DELETE reasoning:
 *   checklist_id → checklists.id: CASCADE
 *     Items belong to a checklist. If the checklist is deleted, items are
 *     meaningless without their parent.
 *   assigned_to → users.id: SET NULL
 *     If the assigned user is removed, unassign the item rather than
 *     deleting it. The test item still needs to be done by someone else.
 */

/** @type {import('node-pg-migrate').ColumnDefinitions | undefined} */
exports.shorthands = undefined;

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.createTable('checklist_items', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    checklist_id: {
      type: 'uuid',
      notNull: true,
      references: 'checklists(id)',
      onDelete: 'CASCADE',
    },
    source_ac_reference: { type: 'text' }, // nullable — traceability back to the BRD clause
    description: { type: 'text', notNull: true },
    assigned_to: {
      type: 'uuid',
      references: 'users(id)',
      onDelete: 'SET NULL',
    },
    status: {
      type: 'checklist_item_status',
      notNull: true,
      default: 'pending',
    },
    comment: { type: 'text' },       // nullable
    evidence_url: { type: 'text' },   // nullable
    due_at: { type: 'timestamptz' },  // nullable — used by Redis reminder scheduling
    completed_at: { type: 'timestamptz' }, // nullable
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });

  // FK indexes
  pgm.createIndex('checklist_items', 'checklist_id');
  pgm.createIndex('checklist_items', 'assigned_to');
  // Status is queried/filtered constantly
  pgm.createIndex('checklist_items', 'status');
  // due_at for reminder scheduling queries
  pgm.createIndex('checklist_items', 'due_at', { where: 'due_at IS NOT NULL' });
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.dropTable('checklist_items');
};
