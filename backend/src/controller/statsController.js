const pool = require('../config/db');
const { success } = require('../utils/response');
const { scopeSql, isUuid } = require('../services/projectAccess');

/**
 * Build a WHERE fragment limiting `brdAlias` rows to the user's projects,
 * optionally narrowed to ?project_id. An inaccessible project_id simply
 * yields zero rows (never a 404), so the project switcher can't probe.
 */
function projectFilter(req, brdAlias, firstParamIndex = 1) {
  const { clause, params } = scopeSql(req.user, brdAlias, firstParamIndex);
  const parts = [`(${clause})`];
  const all = [...params];
  const projectId = req.query.project_id;
  if (projectId) {
    if (!isUuid(projectId)) return { where: 'FALSE', params: [] };
    all.push(projectId);
    parts.push(`${brdAlias}.project_id = $${firstParamIndex + all.length - 1}`);
  }
  return { where: parts.join(' AND '), params: all };
}

const count = (result) => parseInt(result.rows[0].count, 10);

/**
 * GET /api/v1/stats/admin
 * Get high-level counts for the admin dashboard
 */
async function getAdminStats(req, res, next) {
  try {
    const [usersCount, checklistsCount, auditCount, projectsCount] = await Promise.all([
      pool.query('SELECT COUNT(*) FROM users'),
      pool.query('SELECT COUNT(*) FROM checklists'),
      pool.query('SELECT COUNT(*) FROM audit_logs'),
      pool.query('SELECT COUNT(*) FROM projects'),
    ]);

    return success(res, {
      data: {
        totalUsers: count(usersCount),
        activeChecklists: count(checklistsCount),
        auditEvents: count(auditCount),
        totalProjects: count(projectsCount),
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/stats/pm-ba
 * BRD counts across the PM's projects (?project_id to narrow).
 */
async function getPmBaStats(req, res, next) {
  try {
    const { where, params } = projectFilter(req, 'b');
    const q = (extra = '') => pool.query(`SELECT COUNT(*) FROM brds b WHERE ${where} ${extra}`, params);
    const [totalBrds, uploaded, processed, failed] = await Promise.all([
      q(),
      q("AND b.status = 'uploaded'"),
      q("AND b.status = 'processed'"),
      q("AND b.status = 'failed'"),
    ]);

    return success(res, {
      data: {
        totalBrds: count(totalBrds),
        readyForChecklist: count(uploaded),
        processed: count(processed),
        failed: count(failed),
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/stats/business-owner
 */
async function getBusinessOwnerStats(req, res, next) {
  try {
    const { where, params } = projectFilter(req, 'b');
    const [activeReleases, openIssues, pendingApprovals, allProgress] = await Promise.all([
      pool.query(
        `SELECT COUNT(*) FROM checklists c JOIN brds b ON b.id = c.brd_id
         WHERE c.status = 'active' AND ${where}`,
        params
      ),
      pool.query(
        `SELECT COUNT(*) FROM issues i
         JOIN checklist_items ci ON ci.id = i.checklist_item_id
         JOIN checklists c ON c.id = ci.checklist_id JOIN brds b ON b.id = c.brd_id
         WHERE i.status = 'open' AND ${where}`,
        params
      ),
      pool.query(
        `SELECT COUNT(*) FROM signoffs s
         JOIN checklists c ON c.id = s.checklist_id JOIN brds b ON b.id = c.brd_id
         WHERE s.status = 'ready' AND ${where}`,
        params
      ),
      // simple average of completed vs total items for active checklists
      pool.query(
        `SELECT
           COUNT(*) as total_items,
           SUM(CASE WHEN ci.status = 'completed' THEN 1 ELSE 0 END) as completed_items
         FROM checklist_items ci
         JOIN checklists c ON ci.checklist_id = c.id
         JOIN brds b ON b.id = c.brd_id
         WHERE c.status = 'active' AND ${where}`,
        params
      ),
    ]);

    const total = parseInt(allProgress.rows[0].total_items || 0, 10);
    const completed = parseInt(allProgress.rows[0].completed_items || 0, 10);
    const avgCompletion = total > 0 ? Math.round((completed / total) * 100) : 0;

    return success(res, {
      data: {
        activeReleases: count(activeReleases),
        avgCompletion,
        pendingApprovals: count(pendingApprovals),
        openIssues: count(openIssues),
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/stats/business-user
 */
async function getBusinessUserStats(req, res, next) {
  try {
    const userId = req.user.id;
    const { where, params } = projectFilter(req, 'b', 2);
    const q = (extra = '') =>
      pool.query(
        `SELECT COUNT(*) FROM checklist_items ci
         JOIN checklists c ON c.id = ci.checklist_id JOIN brds b ON b.id = c.brd_id
         WHERE ci.assigned_to = $1 AND c.status <> 'draft' AND ${where} ${extra}`,
        [userId, ...params]
      );
    const [total, pending, inProgress, completed, blocked] = await Promise.all([
      q(),
      q("AND ci.status = 'pending'"),
      q("AND ci.status = 'in_progress'"),
      q("AND ci.status = 'completed'"),
      q("AND ci.status IN ('blocked', 'issue_raised')"),
    ]);

    return success(res, {
      data: {
        total: count(total),
        pending: count(pending),
        inProgress: count(inProgress),
        completed: count(completed),
        blocked: count(blocked),
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getAdminStats,
  getPmBaStats,
  getBusinessOwnerStats,
  getBusinessUserStats,
};
