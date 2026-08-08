const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const pool = require('./src/config/db');

async function checkDb() {
  const result = await pool.query("SELECT id, status, jira_issue_key, jira_sync_status FROM issues");
  console.log(result.rows);
  pool.end();
}
checkDb();
