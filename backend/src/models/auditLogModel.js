/**
 * Audit Log Data Access Layer (DAL)
 * Immutable append-only event log for significant system actions
 */

const pool = require('../config/db');

/**
 * Map audit log row to JavaScript object
 */
function mapAuditLogRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    actorId: row.actor_id,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    metadata: row.metadata,
    createdAt: row.created_at,
  };
}

/**
 * Create an audit log entry
 * @param {Object} params
 * @param {string|null} params.actorId - User ID (null for system/AI actions)
 * @param {string} params.action - Action performed (e.g., 'checklist.generated')
 * @param {string} params.entityType - Entity type (e.g., 'checklist')
 * @param {string} params.entityId - Entity UUID
 * @param {Object} [params.metadata] - Additional context (JSON)
 */
async function createAuditLog({ actorId, action, entityType, entityId, metadata = {} }) {
  const query = `
    INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING *;
  `;
  const values = [actorId, action, entityType, entityId, JSON.stringify(metadata)];
  const result = await pool.query(query, values);
  return mapAuditLogRow(result.rows[0]);
}

/**
 * Find audit logs by entity
 */
async function findAuditLogsByEntity(entityType, entityId, limit = 100) {
  const query = `
    SELECT * FROM audit_logs
    WHERE entity_type = $1 AND entity_id = $2
    ORDER BY created_at DESC
    LIMIT $3;
  `;
  const result = await pool.query(query, [entityType, entityId, limit]);
  return result.rows.map(mapAuditLogRow);
}

/**
 * Find audit logs by actor
 */
async function findAuditLogsByActor(actorId, limit = 100) {
  const query = `
    SELECT * FROM audit_logs
    WHERE actor_id = $1
    ORDER BY created_at DESC
    LIMIT $2;
  `;
  const result = await pool.query(query, [actorId, limit]);
  return result.rows.map(mapAuditLogRow);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID_SQL_RE = `'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'`;

/** Checklist id recorded in metadata (key spelling varies), as uuid or NULL. */
const META_CHECKLIST_ID_SQL = `(CASE
  WHEN COALESCE(audit_logs.metadata->>'checklist_id', audit_logs.metadata->>'checklistId') ~ ${UUID_SQL_RE}
  THEN COALESCE(audit_logs.metadata->>'checklist_id', audit_logs.metadata->>'checklistId')::uuid
END)`;

/**
 * Resolves each audit row to a readable label for the entity it touched plus
 * the BRD / release / project it belongs to. Falls back to the checklist id in
 * metadata when the entity itself has since been deleted.
 */
const CONTEXT_JOIN = `
  LEFT JOIN LATERAL (
    SELECT x.entity_label, x.brd_id, b.title AS brd_title,
           COALESCE(x.release_name, b.release_name) AS release_name,
           p.name AS project_name
    FROM (
      SELECT 0 AS prio, p0.name AS entity_label, NULL::uuid AS brd_id, NULL::text AS release_name, p0.id AS project_id
        FROM projects p0 WHERE audit_logs.entity_type = 'project' AND p0.id = audit_logs.entity_id
      UNION ALL
      SELECT 0, b0.title, b0.id, NULL, NULL
        FROM brds b0 WHERE audit_logs.entity_type = 'brd' AND b0.id = audit_logs.entity_id
      UNION ALL
      SELECT 0, c0.release_name, c0.brd_id, c0.release_name, NULL
        FROM checklists c0 WHERE audit_logs.entity_type = 'checklist' AND c0.id = audit_logs.entity_id
      UNION ALL
      SELECT 0, ci.description, c0.brd_id, c0.release_name, NULL
        FROM checklist_items ci JOIN checklists c0 ON c0.id = ci.checklist_id
        WHERE audit_logs.entity_type = 'checklist_item' AND ci.id = audit_logs.entity_id
      UNION ALL
      SELECT 0, g.name, c0.brd_id, c0.release_name, NULL
        FROM checklist_groups g JOIN checklists c0 ON c0.id = g.checklist_id
        WHERE audit_logs.entity_type = 'checklist_group' AND g.id = audit_logs.entity_id
      UNION ALL
      SELECT 0, COALESCE(i.jira_issue_key || ': ', '') || i.description, c0.brd_id, c0.release_name, NULL
        FROM issues i JOIN checklist_items ci ON ci.id = i.checklist_item_id JOIN checklists c0 ON c0.id = ci.checklist_id
        WHERE audit_logs.entity_type = 'issue' AND i.id = audit_logs.entity_id
      UNION ALL
      SELECT 0, 'Sign-off: ' || c0.release_name, c0.brd_id, c0.release_name, NULL
        FROM signoffs s JOIN checklists c0 ON c0.id = s.checklist_id
        WHERE audit_logs.entity_type = 'signoff' AND s.id = audit_logs.entity_id
      UNION ALL
      SELECT 0, COALESCE(u0.display_name, u0.email), NULL, NULL, NULL
        FROM users u0 WHERE audit_logs.entity_type = 'user' AND u0.id = audit_logs.entity_id
      UNION ALL
      SELECT 1, NULL, c0.brd_id, c0.release_name, NULL
        FROM checklists c0 WHERE c0.id = ${META_CHECKLIST_ID_SQL}
    ) x
    LEFT JOIN brds b ON b.id = x.brd_id
    LEFT JOIN projects p ON p.id = COALESCE(x.project_id, b.project_id)
    ORDER BY x.prio
    LIMIT 1
  ) ctx ON TRUE
`;

/** Every UUID-looking string in a metadata object (one level deep, arrays included). */
function metadataUuids(metadata) {
  const out = new Set();
  if (!metadata || typeof metadata !== 'object') return out;
  for (const value of Object.values(metadata)) {
    const values = Array.isArray(value) ? value : [value];
    for (const v of values) if (typeof v === 'string' && UUID_RE.test(v)) out.add(v.toLowerCase());
  }
  return out;
}

/** Escape LIKE wildcards so a search term matches literally. */
function likeTerm(term) {
  return `%${term.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
}

/**
 * Query audit logs with filters and pagination (FR-011)
 * For admin and business_owner audit trail viewing.
 * Newest first. Each log carries `actor`, `context` (what/where it touched)
 * and `people` / `projects` maps naming the ids referenced in its metadata.
 *
 * @param {Object} filters
 * @param {string} [filters.entityType]
 * @param {string} [filters.entityId]
 * @param {string} [filters.action]
 * @param {string} [filters.actorId] - UUID, or 'null' for system actions
 * @param {string} [filters.brdId]
 * @param {string} [filters.q] - Free-text search (actor, action, entity, project, release, metadata)
 * @param {string} [filters.startDate]
 * @param {string} [filters.endDate]
 * @param {number} [filters.page=1]
 * @param {number} [filters.limit=50]
 * @param {Function} [filters.scope] - (nextParamIndex) => { clause, params }
 * @returns {Promise<{logs: Array, total: number, page: number, limit: number}>}
 */
async function findAuditLogs(filters = {}) {
  const {
    entityType,
    entityId,
    action,
    actorId,
    brdId,
    q,
    startDate,
    endDate,
    page = 1,
    limit = 50,
    scope = null,
  } = filters;

  const parsedPage = Math.max(1, parseInt(page, 10) || 1);
  const parsedLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
  const offset = (parsedPage - 1) * parsedLimit;

  const where = [];
  const params = [];
  const add = (value) => {
    params.push(value);
    return `$${params.length}`;
  };

  if (scope) {
    const s = scope(params.length + 1);
    where.push(`(${s.clause})`);
    params.push(...s.params);
  }
  if (brdId) where.push(`ctx.brd_id = ${add(brdId)}`);
  if (entityType) where.push(`audit_logs.entity_type = ${add(entityType)}`);
  if (entityId) where.push(`audit_logs.entity_id = ${add(entityId)}`);
  if (action) where.push(`audit_logs.action = ${add(action)}`);
  if (actorId !== undefined) {
    if (actorId === null || actorId === 'null') where.push('audit_logs.actor_id IS NULL');
    else where.push(`audit_logs.actor_id = ${add(actorId)}`);
  }
  if (startDate) where.push(`audit_logs.created_at >= ${add(startDate)}`);
  if (endDate) where.push(`audit_logs.created_at <= ${add(endDate)}`);
  const term = typeof q === 'string' ? q.trim() : '';
  if (term) {
    const p = add(likeTerm(term));
    where.push(`(
      audit_logs.action ILIKE ${p}
      OR actor.email ILIKE ${p} OR actor.display_name ILIKE ${p}
      OR ctx.entity_label ILIKE ${p} OR ctx.project_name ILIKE ${p}
      OR ctx.brd_title ILIKE ${p} OR ctx.release_name ILIKE ${p}
      OR audit_logs.metadata::text ILIKE ${p}
    )`);
  }

  const from = `
    FROM audit_logs
    LEFT JOIN users actor ON actor.id = audit_logs.actor_id
    ${CONTEXT_JOIN}
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
  `;

  const countResult = await pool.query(`SELECT COUNT(*) AS total ${from}`, params);
  const total = parseInt(countResult.rows[0].total, 10);

  const dataResult = await pool.query(
    `SELECT audit_logs.*,
            actor.email AS actor_email, actor.display_name AS actor_name, actor.role AS actor_role,
            ctx.entity_label, ctx.brd_id AS ctx_brd_id, ctx.brd_title, ctx.release_name, ctx.project_name
     ${from}
     ORDER BY audit_logs.created_at DESC, audit_logs.id DESC
     LIMIT ${add(parsedLimit)} OFFSET ${add(offset)}`,
    params
  );

  // Name the users / projects referenced by id inside metadata.
  const ids = new Set();
  for (const row of dataResult.rows) for (const id of metadataUuids(row.metadata)) ids.add(id);
  const people = {};
  const projects = {};
  if (ids.size) {
    const idList = [...ids];
    const [u, p] = await Promise.all([
      pool.query('SELECT id, email, display_name FROM users WHERE id = ANY($1::uuid[])', [idList]),
      pool.query('SELECT id, name FROM projects WHERE id = ANY($1::uuid[])', [idList]),
    ]);
    for (const r of u.rows) people[r.id] = r.display_name || r.email;
    for (const r of p.rows) projects[r.id] = r.name;
  }
  const pick = (map, keys) => {
    const out = {};
    for (const k of keys) if (map[k]) out[k] = map[k];
    return out;
  };

  const logs = dataResult.rows.map((row) => {
    const refs = metadataUuids(row.metadata);
    return {
      ...mapAuditLogRow(row),
      actor: row.actor_id && (row.actor_email || row.actor_name)
        ? { id: row.actor_id, email: row.actor_email, displayName: row.actor_name, role: row.actor_role }
        : null,
      context: {
        entityLabel: row.entity_label || null,
        brdId: row.ctx_brd_id || null,
        brdTitle: row.brd_title || null,
        releaseName: row.release_name || null,
        projectName: row.project_name || null,
      },
      people: pick(people, refs),
      projects: pick(projects, refs),
    };
  });

  return { logs, total, page: parsedPage, limit: parsedLimit };
}

module.exports = {
  createAuditLog,
  findAuditLogsByEntity,
  findAuditLogsByActor,
  findAuditLogs,
};
