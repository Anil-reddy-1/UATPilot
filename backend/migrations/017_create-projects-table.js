/**
 * Migration 017: Create projects table
 *
 * A project is a client app. The PM is the user who created it (pm_id);
 * only an admin can change pm_id later.
 *
 * ON DELETE: pm_id/created_by → users.id RESTRICT (reassign the project first).
 */

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.createTable('projects', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    name: { type: 'text', notNull: true },
    client_name: { type: 'text' },
    description: { type: 'text' },
    pm_id: { type: 'uuid', notNull: true, references: 'users(id)', onDelete: 'RESTRICT' },
    created_by: { type: 'uuid', notNull: true, references: 'users(id)', onDelete: 'RESTRICT' },
    archived_at: { type: 'timestamptz' }, // reserved; archiving is deferred
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });
  pgm.createIndex('projects', 'pm_id');
  pgm.sql('CREATE UNIQUE INDEX projects_name_lower_uniq ON projects (lower(name));');
  pgm.sql(`
    CREATE TRIGGER set_updated_at BEFORE UPDATE ON projects
    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
  `);
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.dropTable('projects');
};
