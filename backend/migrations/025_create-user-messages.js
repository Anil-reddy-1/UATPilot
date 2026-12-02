/**
 * Migration 025: user-to-user email messages
 *
 * Any user can email people they share a project with (admins: anyone).
 * One row per recipient so delivery status is tracked individually.
 * Sender/recipient FKs SET NULL so the record survives a deleted user;
 * recipient_email keeps who it went to.
 */

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.createTable('user_messages', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    sender_id: { type: 'uuid', references: 'users(id)', onDelete: 'SET NULL' },
    recipient_id: { type: 'uuid', references: 'users(id)', onDelete: 'SET NULL' },
    recipient_email: { type: 'text', notNull: true },
    subject: { type: 'text', notNull: true },
    body: { type: 'text', notNull: true },
    delivery_status: { type: 'text', notNull: true, default: 'pending' }, // pending | sent | failed
    brevo_message_id: { type: 'text' },
    error_details: { type: 'text' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });
  pgm.createIndex('user_messages', ['sender_id', 'created_at']);
  pgm.createIndex('user_messages', 'recipient_id');
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.dropTable('user_messages');
};
