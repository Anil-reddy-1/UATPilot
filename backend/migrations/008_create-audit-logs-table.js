/**
 * Migration 008: Create audit_logs table
 *
 * Immutable event log for all significant system actions.
 * No updated_at — audit logs are append-only.
 *
 * ON DELETE reasoning:
 *   actor_id → users.id: SET NULL
 *   Audit logs MUST persist even if the user is deleted. SET NULL means
 *   "deleted user" while preserving the log entry. actor_id is already
 *   nullable (for system/AI actions that have no human actor).
 */

/** @type {import('node-pg-migrate').ColumnDefinitions | undefined} */
exports.shorthands = undefined;

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.createTable('audit_logs', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    actor_id: {
      type: 'uuid',
      references: 'users(id)',
      onDelete: 'SET NULL',
      // nullable — null for system actions (e.g. AI generation, scheduled jobs)
    },
    action: { type: 'text', notNull: true },       // e.g. "checklist_item.status_changed"
    entity_type: { type: 'text', notNull: true },   // e.g. "checklist_item", "issue", "signoff"
    entity_id: { type: 'uuid', notNull: true },
    metadata: { type: 'jsonb' },                    // { before: {...}, after: {...} }
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });

  // FK index
  pgm.createIndex('audit_logs', 'actor_id');
  // Lookup by entity (most common query pattern)
  pgm.createIndex('audit_logs', ['entity_type', 'entity_id']);
  // Time-range queries for audit reports
  pgm.createIndex('audit_logs', 'created_at');
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.dropTable('audit_logs');
};
