const axios = require('axios');
require('dotenv').config();

async function testJira() {
  const JIRA_BASE_URL = process.env.JIRA_BASE_URL || 'https://anilreddy5251.atlassian.net';
  const JIRA_EMAIL = process.env.JIRA_EMAIL || 'anilreddy5251@gmail.com';
  const JIRA_API_TOKEN = process.env.JIRA_API_TOKEN;
  const PROJECT_KEY = process.env.JIRA_PROJECT_KEY || 'UATPILOT';

  if (!JIRA_API_TOKEN) {
    console.error("Missing JIRA_API_TOKEN in .env");
    return;
  }

  const auth = Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64');

  // Let's first get the projects to verify the project key exists
  try {
    console.log(`Fetching Jira projects for ${JIRA_EMAIL}...`);
    const projRes = await axios.get(`${JIRA_BASE_URL}/rest/api/2/project`, {
      headers: {
        'Authorization': `Basic ${auth}`,
        'Accept': 'application/json'
      }
    });
    
    const projects = projRes.data;
    console.log("Found projects:");
    projects.forEach(p => console.log(`- ${p.name} (Key: ${p.key})`));
    
    const targetProject = projects.find(p => p.key === PROJECT_KEY);
    if (!targetProject) {
      console.error(`\nERROR: Project with key '${PROJECT_KEY}' NOT FOUND! Available keys: ${projects.map(p => p.key).join(', ')}`);
      return;
    }

    console.log(`\nProject ${PROJECT_KEY} exists. Fetching its valid issue types...`);
    const metaRes = await axios.get(`${JIRA_BASE_URL}/rest/api/2/issue/createmeta?projectKeys=${PROJECT_KEY}&expand=projects.issuetypes.fields`, {
      headers: {
        'Authorization': `Basic ${auth}`,
        'Accept': 'application/json'
      }
    });

    const projectMeta = metaRes.data.projects[0];
    if (!projectMeta) {
      console.error(`\nERROR: No createmeta found for project ${PROJECT_KEY}. You might lack create permissions.`);
      return;
    }
    
    const issueTypes = projectMeta.issuetypes;
    console.log(`\nValid Issue Types for ${PROJECT_KEY}:`);
    issueTypes.forEach(t => console.log(`- ${t.name} (ID: ${t.id})`));

    // Try to create an issue with the first available issue type
    const issueTypeName = issueTypes[0].name;
    console.log(`\nAttempting to create an issue of type '${issueTypeName}' in ${PROJECT_KEY}...`);

    const payload = {
      fields: {
        project: { key: PROJECT_KEY },
        summary: "Test sync from UATPilot script",
        description: "This is a test issue to verify Jira API connectivity and permissions.",
        issuetype: { name: issueTypeName }
      }
    };

    const createRes = await axios.post(`${JIRA_BASE_URL}/rest/api/2/issue`, payload, {
      headers: {
        'Authorization': `Basic ${auth}`,
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      }
    });

    console.log(`\nSUCCESS! Created issue: ${createRes.data.key}`);
    console.log(`Link: ${JIRA_BASE_URL}/browse/${createRes.data.key}`);

  } catch (error) {
    console.error("\nFAILED to interact with Jira API.");
    if (error.response) {
      console.error(`Status: ${error.response.status}`);
      console.error(JSON.stringify(error.response.data, null, 2));
    } else {
      console.error(error.message);
    }
  }
}

testJira();
