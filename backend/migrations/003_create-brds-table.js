/**
 * Migration 003: Create brds table
 *
 * Stores uploaded Business Requirements Documents.
 *
 * ON DELETE reasoning:
 *   uploaded_by → users.id: RESTRICT
 *   BRDs are important business documents. Don't allow deleting a user who
 *   uploaded BRDs — admin should reassign or archive the BRDs first.
 */

/** @type {import('node-pg-migrate').ColumnDefinitions | undefined} */
exports.shorthands = undefined;

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.createTable('brds', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    title: { type: 'text', notNull: true },
    original_filename: { type: 'text', notNull: true },
    storage_path: { type: 'text', notNull: true },
    raw_text: { type: 'text' }, // nullable — populated after extraction
    uploaded_by: {
      type: 'uuid',
      notNull: true,
      references: 'users(id)',
      onDelete: 'RESTRICT',
    },
    release_name: { type: 'text', notNull: true },
    status: {
      type: 'brd_status',
      notNull: true,
      default: 'uploaded',
    },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });

  // Index on FK for join performance
  pgm.createIndex('brds', 'uploaded_by');
  // Index on status for filtering
  pgm.createIndex('brds', 'status');
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.dropTable('brds');
};
