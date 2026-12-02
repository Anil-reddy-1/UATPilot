/**
 * Migration 023: Project chat read state
 *
 * project_chat_reads: when each user last read each project's chat. Drives
 * unread counts, and (for admins, who can see every project) marks which
 * chats they follow for notifications.
 */

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.createTable('project_chat_reads', {
    project_id: { type: 'uuid', notNull: true, references: 'projects(id)', onDelete: 'CASCADE' },
    user_id: { type: 'uuid', notNull: true, references: 'users(id)', onDelete: 'CASCADE' },
    last_read_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });
  pgm.addConstraint('project_chat_reads', 'project_chat_reads_pkey', { primaryKey: ['project_id', 'user_id'] });
  pgm.createIndex('project_chat_reads', 'user_id');

  // At most one unread chat notification per user per project: new messages
  // refresh it (ON CONFLICT) instead of piling up.
  pgm.sql(`
    CREATE UNIQUE INDEX notifications_unread_chat_idx
    ON notifications (user_id, related_entity_id)
    WHERE type = 'chat_message' AND is_read = false;
  `);
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.sql('DROP INDEX IF EXISTS notifications_unread_chat_idx');
  pgm.dropTable('project_chat_reads');
};
