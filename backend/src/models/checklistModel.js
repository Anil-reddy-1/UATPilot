/**
 * Checklist Data Access Layer (DAL)
 * Interacts with PostgreSQL checklists and checklist_items tables
 */

const pool = require("../config/db");

/**
 * Map checklist row to JavaScript object
 */
function mapChecklistRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    brdId: row.brd_id,
    releaseName: row.release_name,
    generatedByModel: row.generated_by_model,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    // Include BRD details if joined
    brd: row.brd_title
      ? {
          id: row.brd_id,
          title: row.brd_title,
        }
      : undefined,
  };
}

/**
 * Map checklist item row to JavaScript object
 */
function mapChecklistItemRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    checklistId: row.checklist_id,
    sourceAcReference: row.source_ac_reference,
    description: row.description,
    assignedTo: row.assigned_to,
    status: row.status,
    comment: row.comment,
    evidenceUrl: row.evidence_url,
    hasEvidenceImage: Boolean(row.evidence_path),
    dueAt: row.due_at,
    completedAt: row.completed_at,
    remindedAt: row.reminded_at,
    groupId: row.group_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    // Include assignee details if joined
    assignee: row.assignee_email
      ? {
          id: row.assigned_to,
          email: row.assignee_email,
          displayName: row.assignee_name,
        }
      : null,
    // Include checklist details if joined (for progress queries)
    checklist: row.checklist_release_name
      ? {
          id: row.checklist_id,
          releaseName: row.checklist_release_name,
          status: row.checklist_status,
        }
      : undefined,
  };
}

/**
 * Create a new checklist
 */
async function createChecklist({
  brdId,
  releaseName,
  generatedByModel,
  status = "draft",
}) {
  const query = `
    INSERT INTO checklists (brd_id, release_name, generated_by_model, status)
    VALUES ($1, $2, $3, $4)
    RETURNING *;
  `;
  const values = [brdId, releaseName, generatedByModel, status];
  const result = await pool.query(query, values);
  return mapChecklistRow(result.rows[0]);
}

/**
 * Create a checklist item
 */
async function createChecklistItem({
  checklistId,
  sourceAcReference,
  description,
  assignedTo = null,
  status = "pending",
  dueAt = null,
  groupId = null,
}) {
  const query = `
    INSERT INTO checklist_items (checklist_id, source_ac_reference, description, assigned_to, status, due_at, group_id)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING *;
  `;
  const values = [
    checklistId,
    sourceAcReference,
    description,
    assignedTo,
    status,
    dueAt,
    groupId,
  ];
  const result = await pool.query(query, values);
  return mapChecklistItemRow(result.rows[0]);
}

/**
 * Find checklist by ID
 */
async function findChecklistById(id) {
  const query = `
    SELECT 
      checklists.*,
      brds.title as brd_title
    FROM checklists
    LEFT JOIN brds ON checklists.brd_id = brds.id
    WHERE checklists.id = $1;
  `;
  const result = await pool.query(query, [id]);
  return mapChecklistRow(result.rows[0]);
}

/**
 * Find all checklist items for a checklist
 * @param {string} checklistId - Checklist UUID
 * @param {string} [assignedToFilter] - Optional: filter by assigned_to user ID
 */
async function findChecklistItems(checklistId, assignedToFilter = null) {
  let query = `
    SELECT 
      checklist_items.*,
      users.email as assignee_email,
      users.display_name as assignee_name
    FROM checklist_items
    LEFT JOIN users ON checklist_items.assigned_to = users.id
    WHERE checklist_items.checklist_id = $1
  `;
  const params = [checklistId];

  if (assignedToFilter) {
    params.push(assignedToFilter);
    query += ` AND checklist_items.assigned_to = $${params.length}`;
  }

  query += ` ORDER BY checklist_items.created_at ASC;`;

  const result = await pool.query(query, params);
  return result.rows.map(mapChecklistItemRow);
}

/**
 * Update checklist fields
 */
async function updateChecklist(id, updateFields) {
  const setClauses = [];
  const queryParams = [];

  const allowedFields = {
    status: "status",
    releaseName: "release_name",
    description: "description",
  };

  Object.keys(updateFields).forEach((key) => {
    if (allowedFields[key] && updateFields[key] !== undefined) {
      queryParams.push(updateFields[key]);
      setClauses.push(`${allowedFields[key]} = $${queryParams.length}`);
    }
  });

  if (setClauses.length === 0) {
    return findChecklistById(id);
  }

  queryParams.push(id);

  const query = `
    UPDATE checklists
    SET ${setClauses.join(", ")}, updated_at = CURRENT_TIMESTAMP
    WHERE id = $${queryParams.length}
    RETURNING *;
  `;

  const result = await pool.query(query, queryParams);
  return mapChecklistRow(result.rows[0]);
}

/**
 * Update checklist item fields
 */
async function updateChecklistItem(id, updateFields) {
  const setClauses = [];
  const queryParams = [];

  const allowedFields = {
    description: "description",
    sourceAcReference: "source_ac_reference",
    assignedTo: "assigned_to",
    status: "status",
    comment: "comment",
    evidenceUrl: "evidence_url",
    dueAt: "due_at",
    completedAt: "completed_at",
    remindedAt: "reminded_at",
    groupId: "group_id",
  };

  Object.keys(updateFields).forEach((key) => {
    if (allowedFields[key] && updateFields[key] !== undefined) {
      queryParams.push(updateFields[key]);
      setClauses.push(`${allowedFields[key]} = $${queryParams.length}`);
    }
  });

  if (setClauses.length === 0) {
    const query = "SELECT * FROM checklist_items WHERE id = $1;";
    const result = await pool.query(query, [id]);
    return mapChecklistItemRow(result.rows[0]);
  }

  queryParams.push(id);

  const query = `
    UPDATE checklist_items
    SET ${setClauses.join(", ")}, updated_at = CURRENT_TIMESTAMP
    WHERE id = $${queryParams.length}
    RETURNING *;
  `;

  const result = await pool.query(query, queryParams);
  return mapChecklistItemRow(result.rows[0]);
}

/**
 * Delete checklist item
 */
/**
 * Point an item at a new screenshot. Returns the updated item and the
 * filename it replaced (so the caller can delete the old file).
 */
async function setChecklistItemEvidencePath(id, evidencePath) {
  const result = await pool.query(
    `UPDATE checklist_items ci
     SET evidence_path = $2, updated_at = CURRENT_TIMESTAMP
     FROM checklist_items prev
     WHERE ci.id = prev.id AND ci.id = $1
     RETURNING ci.*, prev.evidence_path AS previous_evidence_path`,
    [id, evidencePath]
  );
  const row = result.rows[0];
  if (!row) return { item: null, previousPath: null };
  return { item: mapChecklistItemRow(row), previousPath: row.previous_evidence_path };
}

/** Stored screenshot filename for an item, or null. */
async function findChecklistItemEvidencePath(id) {
  const result = await pool.query('SELECT evidence_path FROM checklist_items WHERE id = $1', [id]);
  return result.rows[0] ? result.rows[0].evidence_path : null;
}

async function deleteChecklistItem(id) {
  const query = "DELETE FROM checklist_items WHERE id = $1 RETURNING *;";
  const result = await pool.query(query, [id]);
  return mapChecklistItemRow(result.rows[0]);
}

/**
 * Find checklists by BRD ID
 */
async function findChecklistsByBrdId(brdId) {
  const query = `
    SELECT * FROM checklists
    WHERE brd_id = $1
    ORDER BY created_at DESC;
  `;
  const result = await pool.query(query, [brdId]);
  return result.rows.map(mapChecklistRow);
}

/**
 * Find checklist item by ID with assignee details
 * Used for assignment and status update validation
 */
async function findChecklistItemById(id) {
  const query = `
    SELECT 
      checklist_items.*,
      users.email as assignee_email,
      users.display_name as assignee_name
    FROM checklist_items
    LEFT JOIN users ON checklist_items.assigned_to = users.id
    WHERE checklist_items.id = $1;
  `;
  const result = await pool.query(query, [id]);
  return mapChecklistItemRow(result.rows[0]);
}

/**
 * Get checklist progress statistics
 * Returns aggregate counts by status and percentage complete
 * Used by pm_ba and business_owner dashboards
 */
async function getChecklistProgress(checklistId) {
  const query = `
    SELECT 
      status,
      COUNT(*) as count
    FROM checklist_items
    WHERE checklist_id = $1
    GROUP BY status;
  `;
  const result = await pool.query(query, [checklistId]);

  // Initialize all possible statuses with 0
  const progress = {
    pending: 0,
    in_progress: 0,
    completed: 0,
    blocked: 0,
    issue_raised: 0,
    total: 0,
    percentComplete: 0,
  };

  // Populate counts from query results
  result.rows.forEach((row) => {
    const status = row.status;
    const count = parseInt(row.count, 10);
    progress[status] = count;
    progress.total += count;
  });

  // Calculate percentage complete
  if (progress.total > 0) {
    progress.percentComplete = Math.round(
      (progress.completed / progress.total) * 100,
    );
  }

  return progress;
}

/**
 * Find all checklist items assigned to a specific user
 * Returns items with checklist and BRD details for business user dashboard
 * @param {string} userId - User ID (UUID)
 * @param {object} filters - Optional filters: status, checklistId
 */
async function findMyChecklistItems(userId, filters = {}, scope = null) {
  let query = `
    SELECT 
      checklist_items.*,
      users.email as assignee_email,
      users.display_name as assignee_name,
      checklists.release_name as checklist_release_name,
      checklists.status as checklist_status,
      brds.title as brd_title,
      brds.id as brd_id,
      projects.id as project_id,
      projects.name as project_name
    FROM checklist_items
    LEFT JOIN users ON checklist_items.assigned_to = users.id
    LEFT JOIN checklists ON checklist_items.checklist_id = checklists.id
    LEFT JOIN brds ON checklists.brd_id = brds.id
    LEFT JOIN projects ON brds.project_id = projects.id
    WHERE checklist_items.assigned_to = $1
      AND checklists.status <> 'draft'
  `;
  const params = [userId];

  if (scope) {
    const s = scope(params.length + 1);
    params.push(...s.params);
    query += ` AND (${s.clause})`;
  }
  // Optional status filter
  if (filters.status) {
    params.push(filters.status);
    query += ` AND checklist_items.status = $${params.length}`;
  }

  // Optional checklist filter
  if (filters.checklistId) {
    params.push(filters.checklistId);
    query += ` AND checklist_items.checklist_id = $${params.length}`;
  }

  // Order by: incomplete items first (due date, then created date), then completed
  query += `
    ORDER BY 
      CASE WHEN checklist_items.status = 'completed' THEN 1 ELSE 0 END,
      checklist_items.due_at ASC NULLS LAST,
      checklist_items.created_at ASC;
  `;

  const result = await pool.query(query, params);

  return result.rows.map((row) => ({
    ...mapChecklistItemRow(row),
    checklist: {
      id: row.checklist_id,
      releaseName: row.checklist_release_name,
      status: row.checklist_status,
    },
    brd: row.brd_title
      ? {
          id: row.brd_id,
          title: row.brd_title,
        }
      : null,
    project: row.project_id ? { id: row.project_id, name: row.project_name } : null,
  }));
}

module.exports = {
  setChecklistItemEvidencePath,
  findChecklistItemEvidencePath,
  createChecklist,
  createChecklistItem,
  findChecklistById,
  findChecklistItems,
  updateChecklist,
  updateChecklistItem,
  deleteChecklistItem,
  findChecklistsByBrdId,
  findChecklistItemById,
  getChecklistProgress,
  findMyChecklistItems,
};

/**
 * Find all checklists with pagination and filtering
 * Returns checklists with BRD and item count info
 */
async function findAllChecklists({ page = 1, limit = 20, filters = {}, scope = null }) {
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
    whereClauses.push(
      `checklists.status = $${params.length}::checklist_status`,
    );
  }

  if (filters.releaseName) {
    params.push(`%${filters.releaseName}%`);
    whereClauses.push(`checklists.release_name ILIKE $${params.length}`);
  }

  const whereClause =
    whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

  params.push(limit, offset);

  const query = `
    SELECT 
      checklists.*,
      brds.title as brd_title,
      brds.original_filename as brd_filename,
      COUNT(checklist_items.id) as item_count
    FROM checklists
    LEFT JOIN brds ON checklists.brd_id = brds.id
    LEFT JOIN checklist_items ON checklists.id = checklist_items.checklist_id
    ${whereClause}
    GROUP BY checklists.id, brds.title, brds.original_filename
    ORDER BY checklists.created_at DESC
    LIMIT $${params.length - 1} OFFSET $${params.length};
  `;

  const result = await pool.query(query, params);
  return result.rows.map((row) => ({
    ...mapChecklistRow(row),
    brd: row.brd_title
      ? {
          title: row.brd_title,
          filename: row.brd_filename,
        }
      : null,
    itemCount: parseInt(row.item_count) || 0,
  }));
}

/**
 * Count total checklists matching filters
 */
async function countChecklists(filters = {}, scope = null) {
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
    whereClauses.push(`checklists.status = $${params.length}::checklist_status`);
  }

  if (filters.releaseName) {
    params.push(`%${filters.releaseName}%`);
    whereClauses.push(`checklists.release_name ILIKE $${params.length}`);
  }

  const whereClause =
    whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

  const query = `SELECT COUNT(*) as total FROM checklists
    LEFT JOIN brds ON checklists.brd_id = brds.id
    ${whereClause};`;
  const result = await pool.query(query, params);
  return parseInt(result.rows[0].total) || 0;
}

module.exports = {
  createChecklist,
  findChecklistById,
  findChecklistsByBrdId,
  updateChecklist,
  createChecklistItem,
  findChecklistItems,
  findChecklistItemById,
  updateChecklistItem,
  deleteChecklistItem,
  getChecklistProgress,
  findMyChecklistItems,
  findAllChecklists,
  countChecklists,
  setChecklistItemEvidencePath,
  findChecklistItemEvidencePath,
};
