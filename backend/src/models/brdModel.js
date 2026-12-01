/**
 * BRD Data Access Layer (DAL)
 * Interacts with PostgreSQL brds table
 */

const pool = require('../config/db');

/**
 * Map PostgreSQL row to JavaScript object (snake_case → camelCase)
 */
function mapBrdRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    originalFilename: row.original_filename,
    storagePath: row.storage_path,
    rawText: row.raw_text,
    uploadedBy: row.uploaded_by,
    releaseName: row.release_name,
    status: row.status,
    projectId: row.project_id,
    projectName: row.project_name,
    checklistId: row.checklist_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    // Include uploader details if joined
    uploader: row.uploader_email
      ? {
          id: row.uploaded_by,
          email: row.uploader_email,
          displayName: row.uploader_name,
        }
      : undefined,
  };
}

/**
 * Create a new BRD record
 */
async function createBrd({
  title,
  originalFilename,
  storagePath,
  rawText,
  uploadedBy,
  releaseName,
  status = 'uploaded',
  projectId,
}) {
  const query = `
    INSERT INTO brds (title, original_filename, storage_path, raw_text, uploaded_by, release_name, status, project_id)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING *;
  `;
  const values = [title, originalFilename, storagePath, rawText, uploadedBy, releaseName, status, projectId];
  const result = await pool.query(query, values);
  return mapBrdRow(result.rows[0]);
}

/**
 * Find BRD by ID
 */
async function findBrdById(id) {
  const query = `
    SELECT 
      brds.*,
      users.email as uploader_email,
      users.display_name as uploader_name
    FROM brds
    LEFT JOIN users ON brds.uploaded_by = users.id
    WHERE brds.id = $1;
  `;
  const result = await pool.query(query, [id]);
  return mapBrdRow(result.rows[0]);
}

/**
 * Find all BRDs with pagination and filters
 */
async function findAllBrds({ page = 1, limit = 10, status, releaseName, uploadedBy, projectId, scope }) {
  const offset = (page - 1) * limit;
  const whereClauses = [];
  const queryParams = [];

  // scope: (nextParamIndex) => { clause, params } from projectAccess.scopeSql
  if (scope) {
    const { clause, params } = scope(queryParams.length + 1);
    queryParams.push(...params);
    whereClauses.push(`(${clause})`);
  }

  if (projectId) {
    queryParams.push(projectId);
    whereClauses.push(`brds.project_id = $${queryParams.length}`);
  }

  if (status) {
    queryParams.push(status.toLowerCase());
    whereClauses.push(`brds.status = $${queryParams.length}`);
  }

  if (releaseName) {
    queryParams.push(`%${releaseName.trim()}%`);
    whereClauses.push(`brds.release_name ILIKE $${queryParams.length}`);
  }

  if (uploadedBy) {
    queryParams.push(uploadedBy);
    whereClauses.push(`brds.uploaded_by = $${queryParams.length}`);
  }

  const whereString = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  // Get total count
  const countQuery = `SELECT COUNT(*) FROM brds ${whereString};`;
  const countResult = await pool.query(countQuery, queryParams);
  const total = parseInt(countResult.rows[0].count, 10);

  // Fetch paginated rows with uploader details
  const dataParams = [...queryParams, limit, offset];
  const dataQuery = `
    SELECT 
      brds.*,
      users.email as uploader_email,
      users.display_name as uploader_name,
      projects.name as project_name,
      (SELECT c.id FROM checklists c WHERE c.brd_id = brds.id ORDER BY c.created_at DESC LIMIT 1) as checklist_id
    FROM brds
    LEFT JOIN users ON brds.uploaded_by = users.id
    LEFT JOIN projects ON brds.project_id = projects.id
    ${whereString}
    ORDER BY brds.created_at DESC
    LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length};
  `;
  const dataResult = await pool.query(dataQuery, dataParams);

  return {
    brds: dataResult.rows.map(mapBrdRow),
    total,
  };
}

/**
 * Update BRD fields
 */
async function updateBrd(id, updateFields) {
  const setClauses = [];
  const queryParams = [];

  const allowedFields = {
    title: 'title',
    rawText: 'raw_text',
    status: 'status',
    releaseName: 'release_name',
  };

  Object.keys(updateFields).forEach((key) => {
    if (allowedFields[key] && updateFields[key] !== undefined) {
      queryParams.push(updateFields[key]);
      setClauses.push(`${allowedFields[key]} = $${queryParams.length}`);
    }
  });

  if (setClauses.length === 0) {
    return findBrdById(id);
  }

  queryParams.push(id);

  const query = `
    UPDATE brds
    SET ${setClauses.join(', ')}, updated_at = CURRENT_TIMESTAMP
    WHERE id = $${queryParams.length}
    RETURNING *;
  `;

  const result = await pool.query(query, queryParams);
  return mapBrdRow(result.rows[0]);
}

/**
 * Delete BRD record
 */
async function deleteBrd(id) {
  const query = 'DELETE FROM brds WHERE id = $1 RETURNING *;';
  const result = await pool.query(query, [id]);
  return mapBrdRow(result.rows[0]);
}

module.exports = {
  createBrd,
  findBrdById,
  findAllBrds,
  updateBrd,
  deleteBrd,
};
