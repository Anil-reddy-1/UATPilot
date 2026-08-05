/**
 * Migration 004: Create checklists table
 *
 * AI-generated UAT checklists derived from a BRD.
 *
 * ON DELETE reasoning:
 *   brd_id → brds.id: CASCADE
 *   A checklist is derived from a BRD. If the BRD is deleted (e.g. wrong
 *   upload), its checklists are meaningless without the source document.
 */

/** @type {import('node-pg-migrate').ColumnDefinitions | undefined} */
exports.shorthands = undefined;

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.createTable('checklists', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    brd_id: {
      type: 'uuid',
      notNull: true,
      references: 'brds(id)',
      onDelete: 'CASCADE',
    },
    release_name: { type: 'text', notNull: true },
    generated_by_model: { type: 'text', notNull: true }, // e.g. "gemini-2.5-flash"
    status: {
      type: 'checklist_status',
      notNull: true,
      default: 'draft',
    },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });

  pgm.createIndex('checklists', 'brd_id');
  pgm.createIndex('checklists', 'status');
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.dropTable('checklists');
};
