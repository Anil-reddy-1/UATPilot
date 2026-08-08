const pool = require('../config/db');
const { success } = require('../utils/response');

/**
 * GET /api/v1/stats/admin
 * Get high-level counts for the admin dashboard
 */
async function getAdminStats(req, res, next) {
  try {
    const [usersCount, checklistsCount, auditCount] = await Promise.all([
      pool.query('SELECT COUNT(*) FROM users'),
      pool.query('SELECT COUNT(*) FROM checklists'),
      pool.query('SELECT COUNT(*) FROM audit_logs')
    ]);

    return success(res, {
      data: {
        totalUsers: parseInt(usersCount.rows[0].count, 10),
        activeChecklists: parseInt(checklistsCount.rows[0].count, 10),
        auditEvents: parseInt(auditCount.rows[0].count, 10),
      }
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/stats/pm-ba
 */
async function getPmBaStats(req, res, next) {
  try {
    const [totalBrds, uploaded, processed, failed] = await Promise.all([
      pool.query('SELECT COUNT(*) FROM brds'),
      pool.query("SELECT COUNT(*) FROM brds WHERE status = 'uploaded'"),
      pool.query("SELECT COUNT(*) FROM brds WHERE status = 'processed'"),
      pool.query("SELECT COUNT(*) FROM brds WHERE status = 'failed'")
    ]);

    return success(res, {
      data: {
        totalBrds: parseInt(totalBrds.rows[0].count, 10),
        readyForChecklist: parseInt(uploaded.rows[0].count, 10),
        processed: parseInt(processed.rows[0].count, 10),
        failed: parseInt(failed.rows[0].count, 10),
      }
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
    const [activeReleases, openIssues, pendingApprovals, allProgress] = await Promise.all([
      pool.query("SELECT COUNT(*) FROM checklists WHERE status = 'active'"),
      pool.query("SELECT COUNT(*) FROM issues WHERE status = 'open'"),
      pool.query("SELECT COUNT(*) FROM signoffs WHERE status = 'ready'"),
      // simple average of completed vs total items for active checklists
      pool.query(`
        SELECT 
          COUNT(*) as total_items,
          SUM(CASE WHEN ci.status = 'completed' THEN 1 ELSE 0 END) as completed_items
        FROM checklist_items ci
        JOIN checklists c ON ci.checklist_id = c.id
        WHERE c.status = 'active'
      `)
    ]);

    const total = parseInt(allProgress.rows[0].total_items || 0, 10);
    const completed = parseInt(allProgress.rows[0].completed_items || 0, 10);
    const avgCompletion = total > 0 ? Math.round((completed / total) * 100) : 0;

    return success(res, {
      data: {
        activeReleases: parseInt(activeReleases.rows[0].count, 10),
        avgCompletion: avgCompletion,
        pendingApprovals: parseInt(pendingApprovals.rows[0].count, 10),
        openIssues: parseInt(openIssues.rows[0].count, 10),
      }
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
    const [total, pending, inProgress, completed, blocked] = await Promise.all([
      pool.query('SELECT COUNT(*) FROM checklist_items WHERE assigned_to = $1', [userId]),
      pool.query("SELECT COUNT(*) FROM checklist_items WHERE assigned_to = $1 AND status = 'pending'", [userId]),
      pool.query("SELECT COUNT(*) FROM checklist_items WHERE assigned_to = $1 AND status = 'in_progress'", [userId]),
      pool.query("SELECT COUNT(*) FROM checklist_items WHERE assigned_to = $1 AND status = 'completed'", [userId]),
      pool.query("SELECT COUNT(*) FROM checklist_items WHERE assigned_to = $1 AND status IN ('blocked', 'issue_raised')", [userId])
    ]);

    return success(res, {
      data: {
        total: parseInt(total.rows[0].count, 10),
        pending: parseInt(pending.rows[0].count, 10),
        inProgress: parseInt(inProgress.rows[0].count, 10),
        completed: parseInt(completed.rows[0].count, 10),
        blocked: parseInt(blocked.rows[0].count, 10),
      }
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
