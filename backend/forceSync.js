const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
// Explicitly inject the right project key
process.env.JIRA_PROJECT_KEY = 'UAT';

const issueMonitorService = require('./src/services/issueMonitorService');
const pool = require('./src/config/db');

async function forceSync() {
  console.log("Forcing Jira status sync...");
  try {
    await issueMonitorService.pollJiraForStatusUpdates();
    console.log("Sync complete!");
  } catch (err) {
    console.error("Error during sync:", err);
  } finally {
    pool.end();
  }
}

forceSync();
