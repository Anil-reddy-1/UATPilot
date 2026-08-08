exports.up = (pgm) => {
  pgm.createTable('notifications', {
    id: {
      type: 'uuid',
      default: pgm.func('gen_random_uuid()'),
      primaryKey: true,
    },
    user_id: {
      type: 'uuid',
      notNull: true,
      references: '"users"',
      onDelete: 'CASCADE',
    },
    title: {
      type: 'text',
      notNull: true,
    },
    message: {
      type: 'text',
      notNull: true,
    },
    type: {
      type: 'text',
      notNull: true,
    },
    related_entity_type: {
      type: 'text',
    },
    related_entity_id: {
      type: 'uuid',
    },
    is_read: {
      type: 'boolean',
      notNull: true,
      default: false,
    },
    created_at: {
      type: 'timestamp',
      notNull: true,
      default: pgm.func('current_timestamp'),
    },
    updated_at: {
      type: 'timestamp',
      notNull: true,
      default: pgm.func('current_timestamp'),
    },
  });

  pgm.createIndex('notifications', 'user_id');
  pgm.createIndex('notifications', 'is_read');

  pgm.createTrigger('notifications', 'set_updated_at', {
    when: 'BEFORE',
    operation: 'UPDATE',
    level: 'ROW',
    function: 'trigger_set_updated_at',
  });
};

exports.down = (pgm) => {
  pgm.dropTrigger('notifications', 'set_updated_at');
  pgm.dropIndex('notifications', 'is_read');
  pgm.dropIndex('notifications', 'user_id');
  pgm.dropTable('notifications');
};
