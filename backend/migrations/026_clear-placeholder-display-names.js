/**
 * Migration 026: Clear legacy placeholder display names
 *
 * Earlier provisioning filled missing display_name values with 'User' or
 * 'UATPilot User', causing every email-signup user to show the same name.
 * Clear those placeholder values to NULL so UI fallbacks show email prefixes
 * and users are prompted to enter their real name.
 */

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.sql(`
    UPDATE users
    SET display_name = NULL
    WHERE display_name IN ('User', 'UATPilot User');
  `);
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = () => {
  // Irreversible data cleanup — intentionally a no-op on rollback.
};

