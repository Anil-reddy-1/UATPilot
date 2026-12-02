/**
 * Checklist Group Data Access Layer (DAL)
 * Handles database operations for checklist groups and group-user assignments
 */

const pool = require('../config/db');

/**
 * Map checklist_groups row to JavaScript object
 */
function mapGroupRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    checklistId: row.checklist_id,
    name: row.name,
    description: row.description,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    // Include item count if joined
    itemCount: row.item_count ? parseInt(row.item_count, 10) : undefined,
    // Include assigned users if joined
    assignedUsers: row.assigned_users || undefined,
  };
}

/**
 * Create a new checklist group
 */
async function createGroup({ checklistId, name, description = null }) {
  const query = `
    INSERT INTO checklist_groups (checklist_id, name, description)
    VALUES ($1, $2, $3)
    RETURNING *;
  `;
  const values = [checklistId, name, description];
  const result = await pool.query(query, values);
  return mapGroupRow(result.rows[0]);
}

/**
 * Find group by ID
 */
async function findGroupById(id) {
  const query = `
    SELECT 
      cg.*,
      COUNT(DISTINCT ci.id) as item_count,
      COALESCE(
        json_agg(
          DISTINCT jsonb_build_object(
            'id', u.id,
            'email', u.email,
            'displayName', u.display_name,
            'assignedAt', cgu.assigned_at
          )
        ) FILTER (WHERE u.id IS NOT NULL),
        '[]'
      ) as assigned_users
    FROM checklist_groups cg
    LEFT JOIN checklist_items ci ON cg.id = ci.group_id
    LEFT JOIN checklist_group_users cgu ON cg.id = cgu.group_id
    LEFT JOIN users u ON cgu.user_id = u.id
    WHERE cg.id = $1
    GROUP BY cg.id;
  `;
  const result = await pool.query(query, [id]);
  return mapGroupRow(result.rows[0]);
}

/**
 * Find all groups for a checklist
 */
async function findGroupsByChecklistId(checklistId) {
  const query = `
    SELECT 
      cg.*,
      COUNT(DISTINCT ci.id) as item_count,
      COALESCE(
        json_agg(
          DISTINCT jsonb_build_object(
            'id', u.id,
            'email', u.email,
            'displayName', u.display_name,
            'assignedAt', cgu.assigned_at
          )
        ) FILTER (WHERE u.id IS NOT NULL),
        '[]'
      ) as assigned_users
    FROM checklist_groups cg
    LEFT JOIN checklist_items ci ON cg.id = ci.group_id
    LEFT JOIN checklist_group_users cgu ON cg.id = cgu.group_id
    LEFT JOIN users u ON cgu.user_id = u.id
    WHERE cg.checklist_id = $1
    GROUP BY cg.id
    ORDER BY cg.created_at ASC;
  `;
  const result = await pool.query(query, [checklistId]);
  return result.rows.map(mapGroupRow);
}

/**
 * Update group fields (name, description)
 */
async function updateGroup(id, updateFields) {
  const setClauses = [];
  const queryParams = [];

  if (updateFields.name !== undefined) {
    queryParams.push(updateFields.name);
    setClauses.push(`name = $${queryParams.length}`);
  }

  if (updateFields.description !== undefined) {
    queryParams.push(updateFields.description);
    setClauses.push(`description = $${queryParams.length}`);
  }

  if (setClauses.length === 0) {
    return findGroupById(id);
  }

  queryParams.push(id);

  const query = `
    UPDATE checklist_groups
    SET ${setClauses.join(', ')}
    WHERE id = $${queryParams.length}
    RETURNING *;
  `;

  const result = await pool.query(query, queryParams);
  return mapGroupRow(result.rows[0]);
}

/**
 * Delete a checklist group
 * Note: Items in the group will have their group_id set to NULL (ON DELETE SET NULL)
 */
async function deleteGroup(id) {
  const query = 'DELETE FROM checklist_groups WHERE id = $1 RETURNING *;';
  const result = await pool.query(query, [id]);
  return mapGroupRow(result.rows[0]);
}

/**
 * Assign a user to a group
 * Creates a record in checklist_group_users junction table
 */
async function assignUserToGroup(groupId, userId) {
  const query = `
    INSERT INTO checklist_group_users (group_id, user_id)
    VALUES ($1, $2)
    ON CONFLICT ON CONSTRAINT unique_group_user DO NOTHING
    RETURNING *;
  `;
  const result = await pool.query(query, [groupId, userId]);
  return result.rows[0] || null;
}

/**
 * Remove a user from a group
 */
async function removeUserFromGroup(groupId, userId) {
  const query = `
    DELETE FROM checklist_group_users 
    WHERE group_id = $1 AND user_id = $2
    RETURNING *;
  `;
  const result = await pool.query(query, [groupId, userId]);
  return result.rows[0] || null;
}

/**
 * Get all users assigned to a group
 */
async function getGroupUsers(groupId) {
  const query = `
    SELECT 
      u.id,
      u.email,
      u.display_name as "displayName",
      u.role,
      cgu.assigned_at as "assignedAt"
    FROM checklist_group_users cgu
    JOIN users u ON cgu.user_id = u.id
    WHERE cgu.group_id = $1
    ORDER BY cgu.assigned_at ASC;
  `;
  const result = await pool.query(query, [groupId]);
  return result.rows;
}

/**
 * Assign multiple checklist items to a group
 */
async function assignItemsToGroup(itemIds, groupId) {
  if (!itemIds || itemIds.length === 0) {
    return [];
  }

  const query = `
    UPDATE checklist_items
    SET group_id = $1
    WHERE id = ANY($2::uuid[])
    RETURNING id;
  `;
  const result = await pool.query(query, [groupId, itemIds]);
  return result.rows.map((row) => row.id);
}

/**
 * Remove items from a group (set group_id to NULL)
 */
async function removeItemsFromGroup(itemIds) {
  if (!itemIds || itemIds.length === 0) {
    return [];
  }

  // Report the group each item left so the change can be audited against it.
  const query = `
    UPDATE checklist_items ci
    SET group_id = NULL
    FROM checklist_items prev
    WHERE ci.id = prev.id AND ci.id = ANY($1::uuid[])
    RETURNING ci.id, prev.group_id AS previous_group_id;
  `;
  const result = await pool.query(query, [itemIds]);
  return result.rows.map((row) => ({ id: row.id, previousGroupId: row.previous_group_id }));
}

/**
 * Get all checklist items in a group
 */
async function getGroupItems(groupId) {
  const query = `
    SELECT 
      ci.*,
      u.email as assignee_email,
      u.display_name as assignee_name
    FROM checklist_items ci
    LEFT JOIN users u ON ci.assigned_to = u.id
    WHERE ci.group_id = $1
    ORDER BY ci.created_at ASC;
  `;
  const result = await pool.query(query, [groupId]);
  
  return result.rows.map((row) => ({
    id: row.id,
    checklistId: row.checklist_id,
    groupId: row.group_id,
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
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    assignee: row.assignee_email
      ? {
          id: row.assigned_to,
          email: row.assignee_email,
          displayName: row.assignee_name,
        }
      : null,
  }));
}

/**
 * Bulk assign all items in a group to all users in the group
 * This creates individual assignments for each user to each item
 */
async function bulkAssignGroupItemsToUsers(groupId) {
  const query = `
    UPDATE checklist_items ci
    SET assigned_to = (
      SELECT user_id 
      FROM checklist_group_users 
      WHERE group_id = $1 
      LIMIT 1
    )
    WHERE ci.group_id = $1
    AND ci.assigned_to IS NULL
    RETURNING ci.id;
  `;
  const result = await pool.query(query, [groupId]);
  return result.rows.map((row) => row.id);
}

module.exports = {
  createGroup,
  findGroupById,
  findGroupsByChecklistId,
  updateGroup,
  deleteGroup,
  assignUserToGroup,
  removeUserFromGroup,
  getGroupUsers,
  assignItemsToGroup,
  removeItemsFromGroup,
  getGroupItems,
  bulkAssignGroupItemsToUsers,
};
