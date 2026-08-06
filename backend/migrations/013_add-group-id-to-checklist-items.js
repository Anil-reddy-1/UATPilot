/**
 * Migration 013: Add group_id to checklist_items table
 *
 * Links checklist items to groups for batch assignment.
 * Items can optionally belong to a group - nullable field.
 *
 * ON DELETE reasoning:
 *   group_id → checklist_groups.id: SET NULL
 *     If a group is deleted, items should remain but become ungrouped.
 */

/** @type {import('node-pg-migrate').ColumnDefinitions | undefined} */
exports.shorthands = undefined;

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  // Add group_id column to checklist_items
  pgm.addColumn('checklist_items', {
    group_id: {
      type: 'uuid',
      references: 'checklist_groups(id)',
      onDelete: 'SET NULL',
    },
  });

  // Index for efficient group-based queries
  pgm.createIndex('checklist_items', 'group_id', { where: 'group_id IS NOT NULL' });
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.dropColumn('checklist_items', 'group_id');
};
