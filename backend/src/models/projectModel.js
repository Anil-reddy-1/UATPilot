/**
 * Project Data Access Layer
 * Tables: projects, project_members
 */

const pool = require('../config/db');

function mapProjectRow(row) {
  if (!row) return null;
  const project = {
    id: row.id,
    name: row.name,
    clientName: row.client_name,
    description: row.description,
    pmId: row.pm_id,
    createdBy: row.created_by,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (row.pm_email !== undefined) {
    project.pm = { id: row.pm_id, email: row.pm_email, displayName: row.pm_name };
  }
  if (row.brd_count !== undefined) {
    project.brdCount = Number(row.brd_count);
    project.itemCount = Number(row.item_count);
    project.completedItemCount = Number(row.completed_item_count);
    project.openIssueCount = Number(row.open_issue_count);
    project.memberCount = Number(row.member_count);
  }
  return project;
}

function mapMemberRow(row) {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    addedAt: row.added_at,
    addedBy: row.added_by,
  };
}

async function createProject({ name, clientName = null, description = null, pmId, createdBy }, client = pool) {
  const { rows } = await client.query(
    `INSERT INTO projects (name, client_name, description, pm_id, created_by)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [name, clientName, description, pmId, createdBy]
  );
  return mapProjectRow(rows[0]);
}

async function findProjectById(id) {
  const { rows } = await pool.query(
    `SELECT p.*, u.email AS pm_email, u.display_name AS pm_name
     FROM projects p LEFT JOIN users u ON u.id = p.pm_id
     WHERE p.id = $1`,
    [id]
  );
  return mapProjectRow(rows[0]);
}

/**
 * Projects the user can access, with summary counts.
 * Admin sees all; pm_ba sees projects they manage; others see memberships.
 */
async function findProjectsForUser(user) {
  const params = [];
  let where = 'TRUE';
  if (user.role !== 'admin') {
    params.push(user.id);
    where = `(p.pm_id = $1 OR EXISTS (SELECT 1 FROM project_members m WHERE m.project_id = p.id AND m.user_id = $1))`;
  }
  const { rows } = await pool.query(
    `SELECT p.*, u.email AS pm_email, u.display_name AS pm_name,
       (SELECT count(*) FROM brds b WHERE b.project_id = p.id) AS brd_count,
       (SELECT count(*) FROM checklist_items ci JOIN checklists c ON c.id = ci.checklist_id
          JOIN brds b ON b.id = c.brd_id WHERE b.project_id = p.id) AS item_count,
       (SELECT count(*) FROM checklist_items ci JOIN checklists c ON c.id = ci.checklist_id
          JOIN brds b ON b.id = c.brd_id WHERE b.project_id = p.id AND ci.status = 'completed') AS completed_item_count,
       (SELECT count(*) FROM issues i JOIN checklist_items ci ON ci.id = i.checklist_item_id
          JOIN checklists c ON c.id = ci.checklist_id JOIN brds b ON b.id = c.brd_id
          WHERE b.project_id = p.id AND i.status IN ('open', 'assigned')) AS open_issue_count,
       (SELECT count(*) FROM project_members m WHERE m.project_id = p.id) AS member_count
     FROM projects p LEFT JOIN users u ON u.id = p.pm_id
     WHERE ${where}
     ORDER BY lower(p.name)`,
    params
  );
  return rows.map(mapProjectRow);
}

async function updateProject(id, fields) {
  const columns = { name: 'name', clientName: 'client_name', description: 'description', pmId: 'pm_id' };
  const sets = [];
  const values = [];
  for (const [key, column] of Object.entries(columns)) {
    if (fields[key] !== undefined) {
      values.push(fields[key]);
      sets.push(`${column} = $${values.length}`);
    }
  }
  if (sets.length === 0) return findProjectById(id);
  values.push(id);
  await pool.query(`UPDATE projects SET ${sets.join(', ')} WHERE id = $${values.length}`, values);
  return findProjectById(id);
}

async function listMembers(projectId) {
  const { rows } = await pool.query(
    `SELECT u.id, u.email, u.display_name, u.role, m.added_at, m.added_by
     FROM project_members m JOIN users u ON u.id = m.user_id
     WHERE m.project_id = $1
     ORDER BY lower(coalesce(u.display_name, u.email))`,
    [projectId]
  );
  return rows.map(mapMemberRow);
}

async function addMembers(projectId, userIds, addedBy) {
  for (const userId of userIds) {
    await pool.query(
      `INSERT INTO project_members (project_id, user_id, added_by) VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [projectId, userId, addedBy]
    );
  }
  return listMembers(projectId);
}

async function isMember(projectId, userId) {
  const { rows } = await pool.query(
    'SELECT 1 FROM project_members WHERE project_id = $1 AND user_id = $2',
    [projectId, userId]
  );
  return rows.length > 0;
}

async function findBrdsByProject(projectId) {
  const { rows } = await pool.query(
    `SELECT b.id, b.title, b.release_name, b.status, b.original_filename, b.created_at, b.uploaded_by,
            u.display_name AS uploader_name,
            (SELECT c.id FROM checklists c WHERE c.brd_id = b.id ORDER BY c.created_at DESC LIMIT 1) AS checklist_id,
            (SELECT c.status FROM checklists c WHERE c.brd_id = b.id ORDER BY c.created_at DESC LIMIT 1) AS checklist_status
     FROM brds b LEFT JOIN users u ON u.id = b.uploaded_by
     WHERE b.project_id = $1
     ORDER BY b.created_at DESC`,
    [projectId]
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    releaseName: r.release_name,
    status: r.status,
    originalFilename: r.original_filename,
    createdAt: r.created_at,
    uploadedBy: r.uploaded_by,
    uploaderName: r.uploader_name,
    checklistId: r.checklist_id,
    checklistStatus: r.checklist_status,
  }));
}

module.exports = {
  mapProjectRow,
  createProject,
  findProjectById,
  findProjectsForUser,
  updateProject,
  listMembers,
  addMembers,
  isMember,
  findBrdsByProject,
};
