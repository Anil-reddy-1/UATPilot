/**
 * Project Access — the single home for membership rules.
 *
 * Access to a project = admin ∪ project PM (projects.pm_id) ∪ project_members.
 * Manage rights   = admin ∪ project PM.
 *
 * Non-members always get 404 (never 403) so they can't tell a project exists.
 * Membership is read from Postgres on every check — never cached.
 */

const pool = require('../config/db');
const { NotFoundError, ForbiddenError } = require('../utils/error');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v) => typeof v === 'string' && UUID_RE.test(v);

const notFound = () => new NotFoundError(undefined, 'Project');

async function loadProject(projectId) {
  if (!isUuid(projectId)) return null;
  const { rows } = await pool.query('SELECT id, pm_id FROM projects WHERE id = $1', [projectId]);
  return rows[0] || null;
}

async function isMember(projectId, userId) {
  const { rows } = await pool.query(
    'SELECT 1 FROM project_members WHERE project_id = $1 AND user_id = $2',
    [projectId, userId]
  );
  return rows.length > 0;
}

async function canAccessProject(user, projectId) {
  const project = await loadProject(projectId);
  if (!project || !user) return false;
  if (user.role === 'admin') return true;
  if (project.pm_id === user.id) return true;
  return isMember(project.id, user.id);
}

async function assertProjectAccess(user, projectId) {
  if (!(await canAccessProject(user, projectId))) throw notFound();
}

async function assertCanManageProject(user, projectId) {
  const project = await loadProject(projectId);
  if (!project) throw notFound();
  if (user.role === 'admin' || project.pm_id === user.id) return;
  if (await isMember(project.id, user.id)) {
    throw new ForbiddenError('Only the project manager can do this');
  }
  throw notFound();
}

// ---- Resolvers: record id → project id (null when the record doesn't exist)

async function resolve(sql, id) {
  if (!isUuid(id)) return null;
  const { rows } = await pool.query(sql, [id]);
  return rows[0] ? rows[0].project_id : null;
}

const projectIdForBrd = (id) => resolve('SELECT project_id FROM brds WHERE id = $1', id);

const projectIdForChecklist = (id) =>
  resolve('SELECT b.project_id FROM checklists c JOIN brds b ON b.id = c.brd_id WHERE c.id = $1', id);

const projectIdForItem = (id) =>
  resolve(
    `SELECT b.project_id FROM checklist_items ci
     JOIN checklists c ON c.id = ci.checklist_id JOIN brds b ON b.id = c.brd_id
     WHERE ci.id = $1`,
    id
  );

const projectIdForGroup = (id) =>
  resolve(
    `SELECT b.project_id FROM checklist_groups g
     JOIN checklists c ON c.id = g.checklist_id JOIN brds b ON b.id = c.brd_id
     WHERE g.id = $1`,
    id
  );

const projectIdForIssue = (id) =>
  resolve(
    `SELECT b.project_id FROM issues i
     JOIN checklist_items ci ON ci.id = i.checklist_item_id
     JOIN checklists c ON c.id = ci.checklist_id JOIN brds b ON b.id = c.brd_id
     WHERE i.id = $1`,
    id
  );

const projectIdForSignoff = (id) =>
  resolve(
    `SELECT b.project_id FROM signoffs s
     JOIN checklists c ON c.id = s.checklist_id JOIN brds b ON b.id = c.brd_id
     WHERE s.id = $1`,
    id
  );

const resolvers = {
  projectIdForBrd,
  projectIdForChecklist,
  projectIdForItem,
  projectIdForGroup,
  projectIdForIssue,
  projectIdForSignoff,
};

/**
 * Resolve a record to its project, assert the user may access (or manage) it,
 * and return the project id. Missing records and non-members both → 404.
 */
async function assertAccessVia(resolverName, id, user, { manage = false } = {}) {
  const resolver = resolvers[resolverName];
  if (!resolver) throw new Error(`Unknown project resolver: ${resolverName}`);
  const projectId = await resolver(id);
  if (!projectId) throw notFound();
  if (manage) await assertCanManageProject(user, projectId);
  else await assertProjectAccess(user, projectId);
  return projectId;
}

/**
 * SQL fragment restricting a query to projects the user can access.
 * `brdAlias` is the alias of a table with a project_id column (usually brds).
 */
function scopeSql(user, brdAlias, nextParamIndex) {
  if (user && user.role === 'admin') return { clause: 'TRUE', params: [] };
  const p = `$${nextParamIndex}`;
  return {
    clause: `${brdAlias}.project_id IN (SELECT id FROM projects WHERE pm_id = ${p} UNION SELECT project_id FROM project_members WHERE user_id = ${p})`,
    params: [user ? user.id : null],
  };
}

/**
 * Like scopeSql, but for an arbitrary SQL expression that yields a project id.
 */
function scopeSqlExpr(user, projectIdExpr, nextParamIndex) {
  if (user && user.role === 'admin') return { clause: 'TRUE', params: [] };
  const p = `$${nextParamIndex}`;
  return {
    clause: `(${projectIdExpr}) IN (SELECT id FROM projects WHERE pm_id = ${p} UNION SELECT project_id FROM project_members WHERE user_id = ${p})`,
    params: [user ? user.id : null],
  };
}

/**
 * SQL expression resolving an audit_logs row to its project id (NULL when the
 * entity is gone or isn't project-owned, e.g. user.* entries).
 */
const AUDIT_PROJECT_ID_SQL = `CASE audit_logs.entity_type
  WHEN 'project' THEN audit_logs.entity_id
  WHEN 'brd' THEN (SELECT project_id FROM brds WHERE id = audit_logs.entity_id)
  WHEN 'checklist' THEN (SELECT b.project_id FROM checklists c JOIN brds b ON b.id = c.brd_id WHERE c.id = audit_logs.entity_id)
  WHEN 'checklist_item' THEN (SELECT b.project_id FROM checklist_items ci JOIN checklists c ON c.id = ci.checklist_id JOIN brds b ON b.id = c.brd_id WHERE ci.id = audit_logs.entity_id)
  WHEN 'checklist_group' THEN (SELECT b.project_id FROM checklist_groups g JOIN checklists c ON c.id = g.checklist_id JOIN brds b ON b.id = c.brd_id WHERE g.id = audit_logs.entity_id)
  WHEN 'issue' THEN (SELECT b.project_id FROM issues i JOIN checklist_items ci ON ci.id = i.checklist_item_id JOIN checklists c ON c.id = ci.checklist_id JOIN brds b ON b.id = c.brd_id WHERE i.id = audit_logs.entity_id)
  WHEN 'signoff' THEN (SELECT b.project_id FROM signoffs s JOIN checklists c ON c.id = s.checklist_id JOIN brds b ON b.id = c.brd_id WHERE s.id = audit_logs.entity_id)
  ELSE NULL END`;

const ENTITY_RESOLVERS = {
  project: async (id) => ((await loadProject(id)) ? id : null),
  brd: projectIdForBrd,
  checklist: projectIdForChecklist,
  checklist_item: projectIdForItem,
  checklist_group: projectIdForGroup,
  issue: projectIdForIssue,
  signoff: projectIdForSignoff,
};

/**
 * Assert access to an arbitrary audited entity. Non-project entities are
 * admin-only (404 for everyone else).
 */
async function assertEntityAccess(user, entityType, entityId) {
  if (user.role === 'admin') return;
  const resolver = ENTITY_RESOLVERS[entityType];
  const projectId = resolver ? await resolver(entityId) : null;
  if (!projectId) throw notFound();
  await assertProjectAccess(user, projectId);
}

module.exports = {
  scopeSqlExpr,
  AUDIT_PROJECT_ID_SQL,
  assertEntityAccess,
  isUuid,
  canAccessProject,
  assertProjectAccess,
  assertCanManageProject,
  assertAccessVia,
  scopeSql,
  ...resolvers,
};
