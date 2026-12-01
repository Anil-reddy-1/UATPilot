/**
 * Test DB helpers. Requires TEST_DATABASE_URL (see test/globalSetup.js).
 */
if (!process.env.TEST_DATABASE_URL) {
  throw new Error('TEST_DATABASE_URL is required for integration tests (see test/globalSetup.js).');
}
const pool = require('../../src/config/db');

async function resetDb() {
  const { rows } = await pool.query(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'pgmigrations'`
  );
  if (rows.length === 0) return;
  const tables = rows.map((r) => `"${r.tablename}"`).join(', ');
  await pool.query(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
}

async function closeDb() {
  await pool.end();
}

module.exports = { pool, resetDb, closeDb };
