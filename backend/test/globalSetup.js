/**
 * Jest global setup: points the app at TEST_DATABASE_URL and applies migrations.
 * Integration tests need a real Postgres (e.g. the docker-compose `db` service):
 *   docker compose exec -T db createdb -U postgres uatpilot_test
 *   TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/uatpilot_test npm test
 */
const { execSync } = require('child_process');
const path = require('path');

module.exports = async () => {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    // Unit tests don't need a DB; integration helpers fail loudly if it's missing.
    console.warn('TEST_DATABASE_URL not set: skipping migrations (integration tests will fail).');
    return;
  }
  execSync('node scripts/migrate.js up', {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
};
