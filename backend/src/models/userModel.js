const pool = require('../config/db');

/**
 * User Data Access Layer (DAL)
 * Interacts directly with PostgreSQL database using parametrized queries.
 *
 * Schema (PRD):
 *   id (uuid, pk), firebase_uid (text, unique, not null), email (text, unique),
 *   display_name (text), role (user_role enum), created_at, updated_at
 */

/**
 * Map PostgreSQL row to JavaScript user object (snake_case → camelCase)
 */
function mapUserRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    firebaseUid: row.firebase_uid,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Create a new user record in database
 */
async function createUser({ firebaseUid, email, displayName, role = 'business_user' }) {
  const query = `
    INSERT INTO users (firebase_uid, email, display_name, role)
    VALUES ($1, $2, $3, $4)
    RETURNING *;
  `;
  const normalizedName = typeof displayName === 'string' && displayName.trim() ? displayName.trim() : null;
  const values = [firebaseUid, email.toLowerCase().trim(), normalizedName, role.toLowerCase()];
  const result = await pool.query(query, values);
  return mapUserRow(result.rows[0]);
}

/**
 * Find user by ID (UUID or ID string)
 */
async function findUserById(id) {
  const query = 'SELECT * FROM users WHERE id = $1;';
  const result = await pool.query(query, [id]);
  return mapUserRow(result.rows[0]);
}

/**
 * Find user by Firebase UID
 */
async function findUserByFirebaseUid(firebaseUid) {
  const query = 'SELECT * FROM users WHERE firebase_uid = $1;';
  const result = await pool.query(query, [firebaseUid]);
  return mapUserRow(result.rows[0]);
}

/**
 * Find user by Email
 */
async function findUserByEmail(email) {
  const query = 'SELECT * FROM users WHERE LOWER(email) = LOWER($1);';
  const result = await pool.query(query, [email.trim()]);
  return mapUserRow(result.rows[0]);
}

/**
 * Find users with pagination, role filtering, and search
 */
async function findAllUsers({ page = 1, limit = 10, role, search }) {
  const offset = (page - 1) * limit;
  const whereClauses = [];
  const queryParams = [];

  if (role) {
    queryParams.push(role.toLowerCase());
    whereClauses.push(`role = $${queryParams.length}`);
  }

  if (search && search.trim()) {
    queryParams.push(`%${search.trim().toLowerCase()}%`);
    whereClauses.push(`(LOWER(display_name) LIKE $${queryParams.length} OR LOWER(email) LIKE $${queryParams.length})`);
  }

  const whereString = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  // Get total count
  const countQuery = `SELECT COUNT(*) FROM users ${whereString};`;
  const countResult = await pool.query(countQuery, queryParams);
  const total = parseInt(countResult.rows[0].count, 10);

  // Fetch paginated rows
  const dataParams = [...queryParams, limit, offset];
  const dataQuery = `
    SELECT * FROM users
    ${whereString}
    ORDER BY created_at DESC
    LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length};
  `;
  const dataResult = await pool.query(dataQuery, dataParams);

  return {
    users: dataResult.rows.map(mapUserRow),
    total,
  };
}

/**
 * Dynamically update user fields with parameterization
 */
async function updateUser(id, updateFields) {
  const setClauses = [];
  const queryParams = [];

  const allowedFields = {
    displayName: 'display_name',
    role: 'role',
  };

  Object.keys(updateFields).forEach((key) => {
    if (allowedFields[key] && updateFields[key] !== undefined) {
      let value = updateFields[key];
      if (key === 'role') {
        value = String(value).toLowerCase();
      } else if (key === 'displayName' && typeof value === 'string') {
        value = value.trim();
      }
      queryParams.push(value);
      setClauses.push(`${allowedFields[key]} = $${queryParams.length}`);
    }
  });

  if (setClauses.length === 0) {
    return findUserById(id);
  }

  queryParams.push(id);

  const query = `
    UPDATE users
    SET ${setClauses.join(', ')}, updated_at = CURRENT_TIMESTAMP
    WHERE id = $${queryParams.length}
    RETURNING *;
  `;

  const result = await pool.query(query, queryParams);
  return mapUserRow(result.rows[0]);
}

/**
 * Upsert user profile from Firebase sync
 */
async function upsertFirebaseUser({ firebaseUid, email, displayName, role = 'business_user' }) {
  const normalizedName = typeof displayName === 'string' && displayName.trim() ? displayName.trim() : null;
  const query = `
    INSERT INTO users (firebase_uid, email, display_name, role)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT (firebase_uid) DO UPDATE
    SET email = EXCLUDED.email,
        display_name = COALESCE(
          NULLIF(NULLIF(users.display_name, 'User'), 'UATPilot User'),
          EXCLUDED.display_name
        ),
        updated_at = CURRENT_TIMESTAMP
    RETURNING *;
  `;
  const values = [firebaseUid, email.toLowerCase().trim(), normalizedName, role.toLowerCase()];
  const result = await pool.query(query, values);
  return mapUserRow(result.rows[0]);
}

/**
 * Hard delete user record
 */
async function deleteUser(id) {
  const query = 'DELETE FROM users WHERE id = $1 RETURNING *;';
  const result = await pool.query(query, [id]);
  return mapUserRow(result.rows[0]);
}

/**
 * Update user role
 */
async function updateUserRole(id, role) {
  const query = `
    UPDATE users 
    SET role = $2, updated_at = CURRENT_TIMESTAMP 
    WHERE id = $1 
    RETURNING *;
  `;
  const result = await pool.query(query, [id, role.toLowerCase()]);
  return mapUserRow(result.rows[0]);
}

module.exports = {
  createUser,
  findUserById,
  findUserByFirebaseUid,
  findUserByEmail,
  findAllUsers,
  updateUser,
  updateUserRole,
  upsertFirebaseUser,
  deleteUser,
};
