/**
 * Migration 006: Create issues table
 *
 * Defects/issues raised against specific checklist items during UAT.
 *
 * ON DELETE reasoning:
 *   checklist_item_id → checklist_items.id: CASCADE
 *     Issues are bound to a specific checklist item. If the item is deleted
 *     (via cascade from checklist → BRD), the issue record is also removed.
 *   reported_by → users.id: RESTRICT
 *     Don't allow deleting a user who reported issues. Issues form an
 *     accountability/audit trail and the reporter identity must be preserved.
 */

/** @type {import('node-pg-migrate').ColumnDefinitions | undefined} */
exports.shorthands = undefined;

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.createTable('issues', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    checklist_item_id: {
      type: 'uuid',
      notNull: true,
      references: 'checklist_items(id)',
      onDelete: 'CASCADE',
    },
    reported_by: {
      type: 'uuid',
      notNull: true,
      references: 'users(id)',
      onDelete: 'RESTRICT',
    },
    description: { type: 'text', notNull: true },
    severity: {
      type: 'issue_severity',
      notNull: true,
      default: 'medium',
    },
    jira_issue_key: { type: 'text', unique: true }, // nullable, unique — e.g. "UAT-123"
    jira_status: { type: 'text' },                   // nullable — synced from Jira
    status: {
      type: 'issue_status',
      notNull: true,
      default: 'open',
    },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });

  // FK indexes
  pgm.createIndex('issues', 'checklist_item_id');
  pgm.createIndex('issues', 'reported_by');
  // Status is queried/filtered constantly
  pgm.createIndex('issues', 'status');
  // Severity for dashboard filtering
  pgm.createIndex('issues', 'severity');
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.dropTable('issues');
};
