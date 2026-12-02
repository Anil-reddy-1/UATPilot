/**
 * Migration 022: Project chat messages
 *
 * One chat channel per project, visible to everyone with project access
 * (admin ∪ project PM ∪ project_members).
 *
 * Deletes are soft (deleted_at + body cleared) so polling clients can learn
 * about them: every change bumps updated_at, and clients poll by updated_at.
 */

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.createTable('project_messages', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    project_id: { type: 'uuid', notNull: true, references: 'projects(id)', onDelete: 'CASCADE' },
    author_id: { type: 'uuid', references: 'users(id)', onDelete: 'SET NULL' },
    body: { type: 'text' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
    deleted_at: { type: 'timestamptz' },
    deleted_by: { type: 'uuid', references: 'users(id)', onDelete: 'SET NULL' },
  });
  pgm.addConstraint('project_messages', 'project_messages_body_check', {
    check: '(deleted_at IS NOT NULL) OR (body IS NOT NULL AND char_length(body) BETWEEN 1 AND 4000)',
  });
  // History pages (newest first) and poll-for-changes.
  pgm.createIndex('project_messages', ['project_id', { name: 'created_at', sort: 'DESC' }, { name: 'id', sort: 'DESC' }]);
  pgm.createIndex('project_messages', ['project_id', 'updated_at']);
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.dropTable('project_messages');
};
