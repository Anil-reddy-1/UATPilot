/**
 * Signoff Data Access Layer (DAL)
 * Interacts with PostgreSQL signoffs table
 * Part of FR-009: AI Sign-Off Summary Generator and FR-010: Business Owner Approval
 */

const pool = require('../config/db');

/**
 * Map signoff row to JavaScript object
 */
function mapSignoffRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    checklistId: row.checklist_id,
    generatedByModel: row.generated_by_model,
    summaryText: row.summary_text,
    completionStats: row.completion_stats,
    issueStats: row.issue_stats,
    status: row.status,
    decidedBy: row.decided_by,
    decidedAt: row.decided_at,
    rejectionReason: row.rejection_reason,
    cancelledReason: row.cancelled_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    // Include decider details if joined
    decider: row.decider_email
      ? {
          id: row.decided_by,
          email: row.decider_email,
          displayName: row.decider_name,
        }
      : null,
    // Include checklist details if joined
    checklist: row.release_name
      ? {
          id: row.checklist_id,
          releaseName: row.release_name,
          status: row.checklist_status,
          brdId: row.brd_id,
        }
      : null,
  };
}

/**
 * Create a new signoff
 */
async function createSignoff({
  checklistId,
  generatedByModel,
  summaryText,
  completionStats,
  issueStats,
  status = 'ready',
}) {
  const query = `
    INSERT INTO signoffs (
      checklist_id,
      generated_by_model,
      summary_text,
      completion_stats,
      issue_stats,
      status
    )
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING *;
  `;
  const values = [
    checklistId,
    generatedByModel,
    summaryText,
    JSON.stringify(completionStats),
    JSON.stringify(issueStats),
    status,
  ];
  const result = await pool.query(query, values);
  return mapSignoffRow(result.rows[0]);
}

/**
 * Find signoff by ID with related data
 */
async function findSignoffById(id) {
  const query = `
    SELECT 
      signoffs.*,
      users.email as decider_email,
      users.display_name as decider_name,
      checklists.release_name,
      checklists.status as checklist_status,
      checklists.brd_id
    FROM signoffs
    LEFT JOIN users ON signoffs.decided_by = users.id
    LEFT JOIN checklists ON signoffs.checklist_id = checklists.id
    WHERE signoffs.id = $1;
  `;
  const result = await pool.query(query, [id]);
  return mapSignoffRow(result.rows[0]);
}

/**
 * Find signoffs by checklist ID
 * Used to check if a checklist already has a signoff
 */
async function findSignoffsByChecklistId(checklistId) {
  const query = `
    SELECT 
      signoffs.*,
      users.email as decider_email,
      users.display_name as decider_name
    FROM signoffs
    LEFT JOIN users ON signoffs.decided_by = users.id
    WHERE signoffs.checklist_id = $1
    ORDER BY signoffs.created_at DESC;
  `;
  const result = await pool.query(query, [checklistId]);
  return result.rows.map(mapSignoffRow);
}

/**
 * Update signoff fields
 */
async function updateSignoff(id, updateFields, { expectedStatus = null } = {}) {
  const setClauses = [];
  const queryParams = [];

  const allowedFields = {
    status: 'status',
    decidedBy: 'decided_by',
    decidedAt: 'decided_at',
    rejectionReason: 'rejection_reason',
    cancelledReason: 'cancelled_reason',
    summaryText: 'summary_text',
    generatedByModel: 'generated_by_model',
    completionStats: 'completion_stats',
    issueStats: 'issue_stats',
  };

  Object.keys(updateFields).forEach((key) => {
    if (allowedFields[key] && updateFields[key] !== undefined) {
      const v = updateFields[key];
      queryParams.push(v !== null && typeof v === 'object' && !(v instanceof Date) ? JSON.stringify(v) : v);
      setClauses.push(`${allowedFields[key]} = $${queryParams.length}`);
    }
  });

  if (setClauses.length === 0) {
    return findSignoffById(id);
  }

  queryParams.push(id);
  let guard = '';
  if (expectedStatus) {
    queryParams.push(expectedStatus);
    guard = ` AND status = $${queryParams.length}`;
  }

  const query = `
    UPDATE signoffs
    SET ${setClauses.join(', ')}, updated_at = CURRENT_TIMESTAMP
    WHERE id = $${expectedStatus ? queryParams.length - 1 : queryParams.length}${guard}
    RETURNING *;
  `;

  const result = await pool.query(query, queryParams);
  return mapSignoffRow(result.rows[0]);
}

module.exports = {
  createSignoff,
  findSignoffById,
  findSignoffsByChecklistId,
  updateSignoff,
};


/**
 * Find all signoffs with pagination and filtering
 * Returns signoffs with checklist and decider info
 */
async function findAllSignoffs({ page = 1, limit = 20, filters = {}, scope = null }) {
  const offset = (page - 1) * limit;
  const whereClauses = [];
  const params = [];

  if (scope) {
    const s = scope(params.length + 1);
    params.push(...s.params);
    whereClauses.push(`(${s.clause})`);
  }

  if (filters.projectId) {
    params.push(filters.projectId);
    whereClauses.push(`brds.project_id = $${params.length}`);
  }

  if (filters.status) {
    params.push(filters.status);
    whereClauses.push(`signoffs.status = $${params.length}`);
  }

  if (filters.checklistId) {
    params.push(filters.checklistId);
    whereClauses.push(`signoffs.checklist_id = $${params.length}`);
  }

  const whereClause = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  params.push(limit, offset);

  const query = `
    SELECT 
      signoffs.*,
      users.email as decider_email,
      users.display_name as decider_name,
      checklists.release_name,
      checklists.status as checklist_status,
      checklists.brd_id,
      brds.title as brd_title
    FROM signoffs
    LEFT JOIN users ON signoffs.decided_by = users.id
    LEFT JOIN checklists ON signoffs.checklist_id = checklists.id
    LEFT JOIN brds ON checklists.brd_id = brds.id
    ${whereClause}
    ORDER BY signoffs.created_at DESC
    LIMIT $${params.length - 1} OFFSET $${params.length};
  `;

  const result = await pool.query(query, params);
  return result.rows.map((row) => ({
    ...mapSignoffRow(row),
    checklist: row.release_name
      ? {
          id: row.checklist_id,
          releaseName: row.release_name,
          status: row.checklist_status,
          brdId: row.brd_id,
          brd: row.brd_title
            ? {
                title: row.brd_title,
              }
            : null,
        }
      : null,
  }));
}

/**
 * Count total signoffs matching filters
 */
async function countSignoffs(filters = {}, scope = null) {
  const whereClauses = [];
  const params = [];

  if (scope) {
    const s = scope(params.length + 1);
    params.push(...s.params);
    whereClauses.push(`(${s.clause})`);
  }

  if (filters.projectId) {
    params.push(filters.projectId);
    whereClauses.push(`brds.project_id = $${params.length}`);
  }

  if (filters.status) {
    params.push(filters.status);
    whereClauses.push(`signoffs.status = $${params.length}`);
  }

  if (filters.checklistId) {
    params.push(filters.checklistId);
    whereClauses.push(`signoffs.checklist_id = $${params.length}`);
  }

  const whereClause = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const query = `SELECT COUNT(*) as total FROM signoffs
    LEFT JOIN checklists ON signoffs.checklist_id = checklists.id
    LEFT JOIN brds ON checklists.brd_id = brds.id
    ${whereClause};`;
  const result = await pool.query(query, params);
  return parseInt(result.rows[0].total) || 0;
}

module.exports = {
  createSignoff,
  findSignoffById,
  findSignoffsByChecklistId,
  updateSignoff,
  findAllSignoffs,
  countSignoffs,
};
