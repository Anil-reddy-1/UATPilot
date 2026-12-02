/**
 * Issue Data Access Layer (DAL)
 * Interacts with PostgreSQL issues table
 * Part of FR-006: Issue Reporting and FR-007: Jira Integration
 */

const pool = require('../config/db');

/**
 * Map issue row to JavaScript object
 */
function mapIssueRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    checklistItemId: row.checklist_item_id,
    reportedBy: row.reported_by,
    description: row.description,
    severity: row.severity,
    jiraIssueKey: row.jira_issue_key,
    jiraStatus: row.jira_status,
    jiraSyncStatus: row.jira_sync_status,
    status: row.status,
    resolutionNote: row.resolution_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    // Include reporter details if joined
    reporter: row.reporter_email
      ? {
          id: row.reported_by,
          email: row.reporter_email,
          displayName: row.reporter_name,
        }
      : null,
    // Include checklist item details if joined
    checklistItem: row.item_description
      ? {
          id: row.checklist_item_id,
          description: row.item_description,
          status: row.item_status,
        }
      : null,
    // Include BRD and release details if joined (for context)
    brd: row.brd_title
      ? {
          id: row.brd_id,
          title: row.brd_title,
        }
      : null,
    checklist: row.release_name
      ? {
          id: row.checklist_id,
          releaseName: row.release_name,
        }
      : null,
  };
}

/**
 * Create a new issue
 */
async function createIssue({
  checklistItemId,
  reportedBy,
  description,
  severity = 'medium',
  jiraIssueKey = null,
  jiraStatus = null,
  jiraSyncStatus = null,
  status = 'open',
}) {
  const query = `
    INSERT INTO issues (
      checklist_item_id,
      reported_by,
      description,
      severity,
      jira_issue_key,
      jira_status,
      jira_sync_status,
      status
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING *;
  `;
  const values = [
    checklistItemId,
    reportedBy,
    description,
    severity,
    jiraIssueKey,
    jiraStatus,
    jiraSyncStatus,
    status,
  ];
  const result = await pool.query(query, values);
  return mapIssueRow(result.rows[0]);
}

/**
 * Find issue by ID with related data
 */
async function findIssueById(id) {
  const query = `
    SELECT 
      issues.*,
      users.email as reporter_email,
      users.display_name as reporter_name,
      checklist_items.description as item_description,
      checklist_items.status as item_status,
      checklists.id as checklist_id,
      checklists.release_name,
      brds.id as brd_id,
      brds.title as brd_title
    FROM issues
    LEFT JOIN users ON issues.reported_by = users.id
    LEFT JOIN checklist_items ON issues.checklist_item_id = checklist_items.id
    LEFT JOIN checklists ON checklist_items.checklist_id = checklists.id
    LEFT JOIN brds ON checklists.brd_id = brds.id
    WHERE issues.id = $1;
  `;
  const result = await pool.query(query, [id]);
  return mapIssueRow(result.rows[0]);
}

/**
 * Find all issues with optional filters
 * @param {Object} filters - Filter options
 * @param {string} [filters.status] - Filter by issue status
 * @param {string} [filters.severity] - Filter by severity
 * @param {string} [filters.checklistItemId] - Filter by checklist item
 * @param {string} [filters.reportedBy] - Filter by reporter
 * @param {string} [filters.jiraSyncStatus] - Filter by Jira sync status
 */
async function findIssues(filters = {}, scope = null) {
  let query = `
    SELECT 
      issues.*,
      users.email as reporter_email,
      users.display_name as reporter_name,
      checklist_items.description as item_description,
      checklist_items.status as item_status,
      checklists.id as checklist_id,
      checklists.release_name,
      brds.id as brd_id,
      brds.title as brd_title
    FROM issues
    LEFT JOIN users ON issues.reported_by = users.id
    LEFT JOIN checklist_items ON issues.checklist_item_id = checklist_items.id
    LEFT JOIN checklists ON checklist_items.checklist_id = checklists.id
    LEFT JOIN brds ON checklists.brd_id = brds.id
    WHERE 1=1
  `;
  
  const params = [];

  if (scope) {
    const s = scope(params.length + 1);
    params.push(...s.params);
    query += ` AND (${s.clause})`;
  }

  if (filters.projectId) {
    params.push(filters.projectId);
    query += ` AND brds.project_id = $${params.length}`;
  }
  
  if (filters.status) {
    params.push(filters.status);
    query += ` AND issues.status = $${params.length}`;
  }
  
  if (filters.severity) {
    params.push(filters.severity);
    query += ` AND issues.severity = $${params.length}`;
  }
  
  if (filters.checklistItemId) {
    params.push(filters.checklistItemId);
    query += ` AND issues.checklist_item_id = $${params.length}`;
  }
  
  if (filters.reportedBy) {
    params.push(filters.reportedBy);
    query += ` AND issues.reported_by = $${params.length}`;
  }
  
  if (filters.jiraSyncStatus !== undefined) {
    if (filters.jiraSyncStatus === null) {
      query += ` AND issues.jira_sync_status IS NULL`;
    } else {
      params.push(filters.jiraSyncStatus);
      query += ` AND issues.jira_sync_status = $${params.length}`;
    }
  }
  
  query += ` ORDER BY issues.created_at DESC;`;
  
  const result = await pool.query(query, params);
  return result.rows.map(mapIssueRow);
}

/**
 * Update issue fields
 */
async function updateIssue(id, updateFields) {
  const setClauses = [];
  const queryParams = [];

  const allowedFields = {
    description: 'description',
    severity: 'severity',
    jiraIssueKey: 'jira_issue_key',
    jiraStatus: 'jira_status',
    jiraSyncStatus: 'jira_sync_status',
    status: 'status',
    resolutionNote: 'resolution_note',
  };

  Object.keys(updateFields).forEach((key) => {
    if (allowedFields[key] && updateFields[key] !== undefined) {
      queryParams.push(updateFields[key]);
      setClauses.push(`${allowedFields[key]} = $${queryParams.length}`);
    }
  });

  if (setClauses.length === 0) {
    return findIssueById(id);
  }

  queryParams.push(id);

  const query = `
    UPDATE issues
    SET ${setClauses.join(', ')}, updated_at = CURRENT_TIMESTAMP
    WHERE id = $${queryParams.length}
    RETURNING *;
  `;

  const result = await pool.query(query, queryParams);
  return mapIssueRow(result.rows[0]);
}

/**
 * Find issues by checklist item ID
 * Used to check if a checklist item has open issues
 */
async function findIssuesByChecklistItem(checklistItemId) {
  const query = `
    SELECT 
      issues.*,
      users.email as reporter_email,
      users.display_name as reporter_name
    FROM issues
    LEFT JOIN users ON issues.reported_by = users.id
    WHERE issues.checklist_item_id = $1
    ORDER BY issues.created_at DESC;
  `;
  const result = await pool.query(query, [checklistItemId]);
  return result.rows.map(mapIssueRow);
}

/**
 * Count open issues for a checklist item
 * Used to determine if checklist item can be reverted from issue_raised status
 */
async function countOpenIssuesByChecklistItem(checklistItemId) {
  const query = `
    SELECT COUNT(*) as count
    FROM issues
    WHERE checklist_item_id = $1
      AND status NOT IN ('resolved', 'closed');
  `;
  const result = await pool.query(query, [checklistItemId]);
  return parseInt(result.rows[0].count, 10);
}

/**
 * Find all issues with Jira keys that need status sync
 * Used by the polling worker to sync status from Jira
 * Only returns issues that are not already resolved/closed
 */
async function findIssuesNeedingSync() {
  // Open issues, plus resolved/closed ones whose checklist isn't signed off yet
  // (so a reopen that a webhook missed is still caught). Tickets deleted in
  // Jira are skipped: they no longer exist there.
  const query = `
    SELECT i.* FROM issues i
    JOIN checklist_items ci ON ci.id = i.checklist_item_id
    WHERE i.jira_issue_key IS NOT NULL
      AND i.jira_sync_status IS DISTINCT FROM 'deleted'
      AND (
        i.status NOT IN ('resolved', 'closed')
        OR NOT EXISTS (
          SELECT 1 FROM signoffs s WHERE s.checklist_id = ci.checklist_id AND s.status = 'approved'
        )
      )
    ORDER BY i.updated_at ASC;
  `;
  const result = await pool.query(query);
  return result.rows.map(mapIssueRow);
}

/**
 * Find issues with failed Jira sync
 * Used for retry logic
 */
async function findFailedSyncIssues() {
  const query = `
    SELECT 
      issues.*,
      checklist_items.description as item_description,
      checklists.release_name,
      brds.title as brd_title
    FROM issues
    LEFT JOIN checklist_items ON issues.checklist_item_id = checklist_items.id
    LEFT JOIN checklists ON checklist_items.checklist_id = checklists.id
    LEFT JOIN brds ON checklists.brd_id = brds.id
    WHERE issues.jira_sync_status = 'failed'
    ORDER BY issues.created_at ASC;
  `;
  const result = await pool.query(query);
  return result.rows.map(mapIssueRow);
}

module.exports = {
  createIssue,
  findIssueById,
  findIssues,
  updateIssue,
  findIssuesByChecklistItem,
  countOpenIssuesByChecklistItem,
  findIssuesNeedingSync,
  findFailedSyncIssues,
};
