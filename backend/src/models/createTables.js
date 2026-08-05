/**
 * Legacy createTables module — DEPRECATED
 *
 * Database schema is now managed by node-pg-migrate migrations in /migrations.
 * Run: npm run migrate:up
 *
 * This file is kept only to export shared constants for backward compatibility.
 * The initializeTables() function is a no-op.
 */

const { VALID_ROLES, DEFAULT_ROLE } = require('../constants/roles');

async function initializeTables() {
  // No-op — schema managed by node-pg-migrate migrations.
  // Run `npm run migrate:up` instead.
  console.warn('initializeTables() is deprecated. Use `npm run migrate:up` instead.');
}

module.exports = {
  initializeTables,
  VALID_ROLES,
  DEFAULT_ROLE,
};
