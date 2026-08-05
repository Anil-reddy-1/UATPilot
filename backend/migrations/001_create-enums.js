/**
 * Migration 001: Create all enum types
 *
 * Defines 7 PostgreSQL enum types used across the UATPilot schema.
 * Created as a separate migration so table migrations can reference them.
 */

/** @type {import('node-pg-migrate').ColumnDefinitions | undefined} */
exports.shorthands = undefined;

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.createType('user_role', ['business_user', 'pm_ba', 'business_owner', 'admin']);
  pgm.createType('brd_status', ['uploaded', 'processing', 'processed', 'failed']);
  pgm.createType('checklist_status', ['draft', 'active', 'archived']);
  pgm.createType('checklist_item_status', ['pending', 'in_progress', 'completed', 'blocked', 'issue_raised']);
  pgm.createType('issue_severity', ['low', 'medium', 'high', 'critical']);
  pgm.createType('issue_status', ['open', 'assigned', 'resolved', 'closed']);
  pgm.createType('signoff_status', ['draft', 'ready', 'approved', 'rejected']);
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.dropType('signoff_status');
  pgm.dropType('issue_status');
  pgm.dropType('issue_severity');
  pgm.dropType('checklist_item_status');
  pgm.dropType('checklist_status');
  pgm.dropType('brd_status');
  pgm.dropType('user_role');
};
