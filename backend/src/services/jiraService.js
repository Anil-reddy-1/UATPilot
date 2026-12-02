/**
 * Jira Integration Service Module
 * Handles communication with Jira REST API for issue creation and status sync
 * Part of FR-007: Jira Integration
 * 
 * Documentation: https://developer.atlassian.com/cloud/jira/platform/rest/v3/
 * 
 * ASSUMPTION: Using standard "Bug" issue type with JIRA_UAT_LABEL to distinguish
 * UAT issues from QA defects, as per BR-003. This approach does not require
 * custom Jira issue types and works with any Jira instance out of the box.
 */

const axios = require('axios');
const config = require('../config/env');
const logger = require('../utils/logger');

/**
 * Create Jira API client with authentication
 * Uses Basic Auth with email + API token
 * 
 * @returns {Object} Axios instance configured for Jira API
 */
function createJiraClient() {
  if (!config.jira.baseUrl || !config.jira.apiEmail || !config.jira.apiToken) {
    throw new Error('Jira configuration incomplete: JIRA_BASE_URL, JIRA_EMAIL, and JIRA_API_TOKEN are required');
  }

  const auth = Buffer.from(`${config.jira.apiEmail}:${config.jira.apiToken}`).toString('base64');

  return axios.create({
    baseURL: `${config.jira.baseUrl}/rest/api/2`,
    headers: {
      'Authorization': `Basic ${auth}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    timeout: 15000, // 15 second timeout
  });
}

/**
 * Generate Jira issue summary from description
 * Truncates to reasonable length for Jira summary field
 * 
 * @param {string} description - Full issue description
 * @returns {string} Short summary suitable for Jira issue title
 */
function generateIssueSummary(description) {
  const maxLength = 100;
  const cleanDescription = description.trim().replace(/\s+/g, ' ');
  
  if (cleanDescription.length <= maxLength) {
    return cleanDescription;
  }
  
  // Truncate at word boundary
  const truncated = cleanDescription.substring(0, maxLength);
  const lastSpace = truncated.lastIndexOf(' ');
  
  if (lastSpace > maxLength * 0.7) {
    return truncated.substring(0, lastSpace) + '...';
  }
  
  return truncated + '...';
}

/**
 * Format issue description for Jira with traceability links
 * Includes back-link to internal system for context
 * 
 * @param {Object} issueData - Issue information
 * @param {string} issueData.description - User-provided description
 * @param {string} issueData.checklistItemId - Checklist item UUID
 * @param {string} issueData.brdTitle - BRD title for context
 * @param {string} issueData.releaseName - Release name
 * @param {string} issueData.reporterEmail - Reporter email
 * @returns {string} Formatted description for Jira
 */
function formatJiraDescription(issueData) {
  const { description, checklistItemId, brdTitle, releaseName, reporterEmail, taskDescription } = issueData;
  
  // Using Jira Wiki Markup format (works in both Cloud and Server)
  return `
h3. UAT Issue Report

${description}

----

h4. Failed Task Description
{quote}
${taskDescription || "Not provided"}
{quote}

----

h4. Traceability Information

*BRD:* ${brdTitle}
*Release:* ${releaseName}
*Checklist Item ID:* ${checklistItemId}
*Reported By:* ${reporterEmail}
*Origin:* UAT Testing (not a QA defect)

_This issue was automatically created from UAT Pilot. The ${config.jira.uatLabel} label distinguishes it from QA defects._
  `.trim();
}

/**
 * Create an issue in Jira
 * 
 * @param {Object} issueData - Issue creation parameters
 * @param {string} issueData.description - Issue description
 * @param {string} issueData.severity - Severity level (low, medium, high, critical)
 * @param {string} issueData.checklistItemId - UUID of checklist item
 * @param {string} issueData.brdTitle - BRD title for context
 * @param {string} issueData.releaseName - Release name
 * @param {string} issueData.reporterEmail - Email of user who reported the issue
 * @returns {Promise<Object>} Jira issue details { issueKey, issueId, issueUrl }
 * @throws {Error} If Jira API call fails
 */
async function createJiraIssue(issueData) {
  const { description, severity, checklistItemId, brdTitle, releaseName, reporterEmail, taskDescription } = issueData;

  // Validate required Jira config
  if (!config.jira.projectKey) {
    throw new Error('JIRA_PROJECT_KEY is not configured');
  }

  const client = createJiraClient();
  
  // Map severity to Jira priority (common mapping)
  const priorityMap = {
    low: 'Low',
    medium: 'Medium',
    high: 'High',
    critical: 'Highest',
  };
  
  const priority = priorityMap[severity] || 'Medium';
  
  const summary = generateIssueSummary(description);
  const formattedDescription = formatJiraDescription({
    description,
    checklistItemId,
    brdTitle,
    releaseName,
    reporterEmail,
    taskDescription,
  });

  // Jira issue payload
  const payload = {
    fields: {
      project: {
        key: config.jira.projectKey,
      },
      summary,
      description: formattedDescription,
      issuetype: {
        name: 'Task', // Standard issue type universally supported
      },
      priority: {
        name: priority,
      },
      labels: [config.jira.uatLabel], // Critical: this label keeps UAT issues separate from QA defects
    },
  };

  try {
    logger.debug('Creating Jira issue', {
      projectKey: config.jira.projectKey,
      summary,
      severity,
      label: config.jira.uatLabel,
    });

    const response = await client.post('/issue', payload);

    const issueKey = response.data.key;
    const issueId = response.data.id;
    const issueUrl = `${config.jira.baseUrl}/browse/${issueKey}`;

    logger.info('Jira issue created successfully', {
      issueKey,
      issueId,
      checklistItemId,
    });

    return {
      issueKey,
      issueId,
      issueUrl,
    };
  } catch (error) {
    // Extract meaningful error from Jira API response
    const errorMessage = error.response?.data?.errorMessages?.[0] 
      || error.response?.data?.errors 
      || error.message;
    
    const statusCode = error.response?.status;

    logger.error('Failed to create Jira issue', {
      error: errorMessage,
      statusCode,
      projectKey: config.jira.projectKey,
      checklistItemId,
    });

    // Provide detailed error for debugging
    if (statusCode === 400) {
      throw new Error(`Jira API validation error: ${JSON.stringify(errorMessage)}`);
    } else if (statusCode === 401 || statusCode === 403) {
      throw new Error('Jira authentication failed - check JIRA_EMAIL and JIRA_API_TOKEN');
    } else if (statusCode === 404) {
      throw new Error(`Jira project '${config.jira.projectKey}' not found`);
    }

    throw new Error(`Jira API error: ${errorMessage}`);
  }
}

/**
 * Get issue status from Jira
 * Used for polling-based status synchronization
 * 
 * @param {string} issueKey - Jira issue key (e.g., "UAT-123")
 * @returns {Promise<Object>} Issue status details { status, statusCategory, updated }
 * @throws {Error} If Jira API call fails
 */
async function getJiraIssueStatus(issueKey) {
  const client = createJiraClient();

  try {
    logger.debug('Fetching Jira issue status', { issueKey });

    const response = await client.get(`/issue/${issueKey}`, {
      params: {
        fields: 'status,updated',
      },
    });

    const status = response.data.fields.status.name;
    const statusCategory = response.data.fields.status.statusCategory.key; // todo, indeterminate, done
    const updated = response.data.fields.updated;

    logger.debug('Jira issue status retrieved', {
      issueKey,
      status,
      statusCategory,
      updated,
    });

    return {
      status,
      statusCategory,
      updated,
    };
  } catch (error) {
    const errorMessage = error.response?.data?.errorMessages?.[0] || error.message;
    const statusCode = error.response?.status;

    logger.error('Failed to fetch Jira issue status', {
      issueKey,
      error: errorMessage,
      statusCode,
    });

    if (statusCode === 404) {
      throw new Error(`Jira issue '${issueKey}' not found`);
    }

    throw new Error(`Jira API error: ${errorMessage}`);
  }
}

/**
 * Get multiple issue statuses in bulk
 * More efficient than individual calls when syncing many issues
 * 
 * @param {string[]} issueKeys - Array of Jira issue keys
 * @returns {Promise<Object>} Map of issueKey -> status details
 */
async function getJiraIssueStatusBulk(issueKeys) {
  if (!issueKeys || issueKeys.length === 0) {
    return {};
  }

  const client = createJiraClient();

  try {
    // Use JQL search for bulk retrieval
    const jql = `key in (${issueKeys.join(',')})`;
    
    logger.debug('Fetching Jira issue statuses in bulk', {
      issueCount: issueKeys.length,
    });

    const response = await client.get('/search/jql', {
      params: {
        jql,
        fields: 'status,updated',
        maxResults: issueKeys.length,
        // Don't fail the whole batch if one key no longer exists
        validateQuery: 'warn',
      },
    });

    const statusMap = {};
    response.data.issues.forEach((issue) => {
      statusMap[issue.key] = {
        status: issue.fields.status.name,
        statusCategory: issue.fields.status.statusCategory.key,
        updated: issue.fields.updated,
      };
    });

    logger.info('Jira issue statuses retrieved in bulk', {
      issueCount: Object.keys(statusMap).length,
    });

    return statusMap;
  } catch (error) {
    const errorMessage = error.response?.data?.errorMessages?.[0] || error.message;

    logger.error('Failed to fetch Jira issue statuses in bulk', {
      error: errorMessage,
      issueCount: issueKeys.length,
    });

    throw new Error(`Jira bulk API error: ${errorMessage}`);
  }
}

/**
 * Map Jira status to our internal status
 * Jira status categories: new, indeterminate, done
 * Our statuses: open, assigned, resolved, closed
 * 
 * @param {string} jiraStatus - Jira status name
 * @param {string} jiraStatusCategory - Jira status category key
 * @returns {string} Internal issue status
 */
function mapJiraStatusToInternal(jiraStatus, jiraStatusCategory) {
  const statusLower = jiraStatus.toLowerCase();
  
  // Handle done category
  if (jiraStatusCategory === 'done') {
    if (statusLower.includes('closed')) {
      return 'closed';
    }
    return 'resolved';
  }
  
  // Handle in-progress states
  if (jiraStatusCategory === 'indeterminate') {
    return 'assigned';
  }
  
  // Default to open for new/todo
  return 'open';
}

/**
 * Verify Jira connection and configuration
 * Used for health checks and initialization
 * 
 * @returns {Promise<boolean>} True if Jira is accessible and configured correctly
 */
async function verifyJiraConnection() {
  if (!config.jira.baseUrl || !config.jira.apiEmail || !config.jira.apiToken) {
    logger.warn('Jira configuration incomplete');
    return false;
  }

  try {
    const client = createJiraClient();
    
    // Verify project exists
    const response = await client.get(`/project/${config.jira.projectKey}`);
    
    logger.info('Jira connection verified', {
      projectKey: config.jira.projectKey,
      projectName: response.data.name,
    });

    return true;
  } catch (error) {
    logger.error('Jira connection verification failed', {
      error: error.response?.data?.errorMessages?.[0] || error.message,
    });
    return false;
  }
}

/**
 * Add a comment to a Jira issue (used when a PM resolves an issue in UATPilot).
 */
async function addJiraComment(issueKey, body) {
  const client = createJiraClient();
  await client.post(`/issue/${issueKey}/comment`, { body });
  logger.info('Jira comment added', { issueKey });
}

module.exports = {
  addJiraComment,
  createJiraIssue,
  getJiraIssueStatus,
  getJiraIssueStatusBulk,
  mapJiraStatusToInternal,
  verifyJiraConnection,
};
