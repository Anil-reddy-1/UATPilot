/**
 * Migration 012: Create checklist_groups table
 *
 * Groups allow batching checklist items together for bulk assignment to users.
 * Each group can have multiple users assigned and contains multiple checklist items.
 *
 * ON DELETE reasoning:
 *   checklist_id → checklists.id: CASCADE
 *     If the parent checklist is deleted, its groups become meaningless.
 */

/** @type {import('node-pg-migrate').ColumnDefinitions | undefined} */
exports.shorthands = undefined;

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  // Create checklist_groups table
  pgm.createTable('checklist_groups', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    checklist_id: {
      type: 'uuid',
      notNull: true,
      references: 'checklists(id)',
      onDelete: 'CASCADE',
    },
    name: { type: 'text', notNull: true }, // e.g., "Login & Authentication Tests"
    description: { type: 'text' }, // Optional detailed description
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });

  // Create junction table for group-to-user assignments (many-to-many)
  pgm.createTable('checklist_group_users', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    group_id: {
      type: 'uuid',
      notNull: true,
      references: 'checklist_groups(id)',
      onDelete: 'CASCADE',
    },
    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users(id)',
      onDelete: 'CASCADE',
    },
    assigned_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });

  // Indexes for efficient queries
  pgm.createIndex('checklist_groups', 'checklist_id');
  pgm.createIndex('checklist_group_users', 'group_id');
  pgm.createIndex('checklist_group_users', 'user_id');
  
  // Unique constraint to prevent duplicate user assignments to same group
  pgm.addConstraint('checklist_group_users', 'unique_group_user', {
    unique: ['group_id', 'user_id'],
  });
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.dropTable('checklist_group_users');
  pgm.dropTable('checklist_groups');
};
