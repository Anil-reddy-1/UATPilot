/**
 * Migration 018: Create project_members table
 *
 * Testers (business_user) and business owners added to a project by its PM.
 * The PM is not stored here: access = admin ∪ projects.pm_id ∪ project_members.
 */

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.createTable('project_members', {
    project_id: { type: 'uuid', notNull: true, references: 'projects(id)', onDelete: 'CASCADE' },
    user_id: { type: 'uuid', notNull: true, references: 'users(id)', onDelete: 'CASCADE' },
    added_by: { type: 'uuid', references: 'users(id)', onDelete: 'SET NULL' },
    added_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });
  pgm.addConstraint('project_members', 'project_members_pkey', { primaryKey: ['project_id', 'user_id'] });
  pgm.createIndex('project_members', 'user_id');
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.dropTable('project_members');
};
