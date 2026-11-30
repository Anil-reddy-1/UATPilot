/**
 * Migration 016: Enhance notifications table for Brevo email delivery tracking,
 * idempotency, retry tracking, and error logging.
 */

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.addColumns('notifications', {
    recipient_email: { type: 'text' },
    subject: { type: 'text' },
    template_id: { type: 'text' },
    template_params: { type: 'jsonb' },
    scheduled_at: { type: 'timestamptz' },
    sent_at: { type: 'timestamptz' },
    brevo_message_id: { type: 'text' },
    delivery_status: { type: 'text', default: 'in_app_only' },
    retry_count: { type: 'integer', notNull: true, default: 0 },
    error_details: { type: 'text' },
    idempotency_key: { type: 'text' },
  });

  pgm.createIndex('notifications', 'delivery_status');
  pgm.createIndex('notifications', 'idempotency_key', {
    unique: true,
    where: 'idempotency_key IS NOT NULL',
  });
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.dropIndex('notifications', 'idempotency_key', { ifExists: true });
  pgm.dropIndex('notifications', 'delivery_status', { ifExists: true });
  pgm.dropColumns('notifications', [
    'recipient_email',
    'subject',
    'template_id',
    'template_params',
    'scheduled_at',
    'sent_at',
    'brevo_message_id',
    'delivery_status',
    'retry_count',
    'error_details',
    'idempotency_key',
  ]);
};
