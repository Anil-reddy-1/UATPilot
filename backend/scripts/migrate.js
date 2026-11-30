#!/usr/bin/env node
/**
 * Migration runner wrapper
 * Loads env vars from root .env and runs node-pg-migrate CLI.
 *
 * Usage:
 *   node scripts/migrate.js up          # run all pending migrations
 *   node scripts/migrate.js down        # rollback last migration
 *   node scripts/migrate.js down 3      # rollback last 3 migrations
 *   node scripts/migrate.js redo        # rollback + re-apply last migration
 */
const { execSync } = require('child_process');
const path = require('path');

// Load root .env first, then backend .env for overrides
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

// Required for Supabase pooler connections; disable SSL for local Postgres
const isLocalDb =
  !process.env.DATABASE_URL ||
  /(@(localhost|127\.0\.0\.1|db)[:/])|sslmode=disable/i.test(process.env.DATABASE_URL);
process.env.PGSSLMODE = process.env.PGSSLMODE || (isLocalDb ? 'disable' : 'no-verify');

const args = process.argv.slice(2).join(' ') || 'up';
const migrationsDir = path.resolve(__dirname, '../migrations');

console.log(`Running migration: node-pg-migrate ${args}`);
console.log(`Migrations dir: ${migrationsDir}`);

try {
  execSync(
    `npx node-pg-migrate ${args} --migrations-dir "${migrationsDir}" --database-url-var DATABASE_URL`,
    {
      stdio: 'inherit',
      env: process.env,
      cwd: path.resolve(__dirname, '..'),
    }
  );
} catch (err) {
  process.exit(1);
}
