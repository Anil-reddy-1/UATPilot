const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const jiraService = require('./src/services/jiraService');

async function testJiraSearch() {
  console.log("Testing Jira search...");
  try {
    const statusMap = await jiraService.getJiraIssueStatusBulk(['UAT-1', 'UAT-2']);
    console.log("SUCCESS!", statusMap);
  } catch (err) {
    console.error("ERROR:", err.message);
  }
}

testJiraSearch();
