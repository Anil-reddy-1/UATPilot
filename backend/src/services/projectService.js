/**
 * Project Service — projects, membership, PM changes, moving BRDs.
 * All membership rules come from projectAccess.
 */

const pool = require('../config/db');
const projectModel = require('../models/projectModel');
const userModel = require('../models/userModel');
const auditLogModel = require('../models/auditLogModel');
const access = require('./projectAccess');
const redisService = require('./redisService');
const notificationService = require('./notificationService');
const logger = require('../utils/logger');
const { BadRequestError, ConflictError, ForbiddenError, NotFoundError } = require('../utils/error');

const MEMBER_ROLES = ['business_user', 'business_owner'];

function mapUniqueViolation(err) {
  if (err && err.code === '23505') return new ConflictError('A project with this name already exists');
  return err;
}

async function createProject({ name, clientName, description }, user) {
  try {
    const project = await projectModel.createProject({
      name,
      clientName,
      description,
      pmId: user.id,
      createdBy: user.id,
    });
    await auditLogModel.createAuditLog({
      actorId: user.id,
      action: 'project.created',
      entityType: 'project',
      entityId: project.id,
      metadata: { name },
    });
    return projectModel.findProjectById(project.id);
  } catch (err) {
    throw mapUniqueViolation(err);
  }
}

async function listProjects(user) {
  return projectModel.findProjectsForUser(user);
}

async function getProject(projectId, user) {
  await access.assertProjectAccess(user, projectId);
  const project = await projectModel.findProjectById(projectId);
  const brds = await projectModel.findBrdsByProject(projectId);
  const brdsByRelease = {};
  for (const brd of brds) {
    (brdsByRelease[brd.releaseName] = brdsByRelease[brd.releaseName] || []).push(brd);
  }
  const canManage = user.role === 'admin' || project.pmId === user.id;
  return { ...project, brdsByRelease, canManage };
}

async function updateProject(projectId, fields, user) {
  await access.assertCanManageProject(user, projectId);
  const { pmId, ...rest } = fields;

  if (pmId !== undefined) {
    if (user.role !== 'admin') throw new ForbiddenError('Only an admin can change the project manager');
    await changePm(projectId, pmId, user);
  }

  try {
    const updated = await projectModel.updateProject(projectId, rest);
    if (Object.keys(rest).length > 0) {
      await auditLogModel.createAuditLog({
        actorId: user.id,
        action: 'project.updated',
        entityType: 'project',
        entityId: projectId,
        metadata: { updated_fields: Object.keys(rest) },
      });
    }
    return updated;
  } catch (err) {
    throw mapUniqueViolation(err);
  }
}

async function changePm(projectId, newPmId, actor) {
  const project = await projectModel.findProjectById(projectId);
  if (!project) throw new NotFoundError(undefined, 'Project');
  if (project.pmId === newPmId) return project;

  const newPm = await userModel.findUserById(newPmId);
  if (!newPm || newPm.role !== 'pm_ba') throw new BadRequestError('New project manager must be a PM/BA user');

  await projectModel.updateProject(projectId, { pmId: newPmId });
  // A PM is never also a member; drop any stale membership row.
  await pool.query('DELETE FROM project_members WHERE project_id = $1 AND user_id = $2', [projectId, newPmId]);

  await auditLogModel.createAuditLog({
    actorId: actor.id,
    action: 'project.pm_changed',
    entityType: 'project',
    entityId: projectId,
    metadata: { from: project.pmId, to: newPmId },
  });

  await notificationService.createNotification({
    userId: project.pmId,
    title: `You are no longer the PM of ${project.name}`,
    message: `${actor.name || 'An admin'} handed "${project.name}" to ${newPm.displayName || newPm.email}.`,
    type: 'project_pm_changed',
    relatedEntityType: 'project',
    relatedEntityId: projectId,
  });
  await notificationService.createNotification({
    userId: newPmId,
    title: `You are now the PM of ${project.name}`,
    message: `${actor.name || 'An admin'} made you the project manager of "${project.name}".`,
    type: 'project_pm_changed',
    relatedEntityType: 'project',
    relatedEntityId: projectId,
  });
  return projectModel.findProjectById(projectId);
}

async function listMembers(projectId, user) {
  await access.assertProjectAccess(user, projectId);
  return projectModel.listMembers(projectId);
}

async function addMembers(projectId, userIds, user) {
  await access.assertCanManageProject(user, projectId);
  for (const id of userIds) {
    const candidate = access.isUuid(id) ? await userModel.findUserById(id) : null;
    if (!candidate) throw new BadRequestError(`User ${id} not found`);
    if (!MEMBER_ROLES.includes(candidate.role)) {
      throw new BadRequestError('Only business users and business owners can be project members');
    }
  }
  const members = await projectModel.addMembers(projectId, userIds, user.id);
  await auditLogModel.createAuditLog({
    actorId: user.id,
    action: 'project.member_added',
    entityType: 'project',
    entityId: projectId,
    metadata: { user_ids: userIds },
  });
  return members;
}

/**
 * Unassign a user's non-completed items under `projectId` and drop their
 * group memberships there. Runs on the given transaction client.
 */
async function unassignUserInProject(client, projectId, userId, { brdId = null } = {}) {
  const params = [projectId, userId];
  let brdFilter = '';
  if (brdId) {
    params.push(brdId);
    brdFilter = 'AND b.id = $3';
  }
  const { rows } = await client.query(
    `UPDATE checklist_items ci SET assigned_to = NULL
     FROM checklists c JOIN brds b ON b.id = c.brd_id
     WHERE ci.checklist_id = c.id AND b.project_id = $1 AND ci.assigned_to = $2
       AND ci.status <> 'completed' ${brdFilter}
     RETURNING ci.id`,
    params
  );
  await client.query(
    `DELETE FROM checklist_group_users gu USING checklist_groups g, checklists c, brds b
     WHERE gu.group_id = g.id AND g.checklist_id = c.id AND c.brd_id = b.id
       AND b.project_id = $1 AND gu.user_id = $2 ${brdFilter}`,
    params
  );
  return rows.map((r) => r.id);
}

async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function cancelReminders(itemIds) {
  for (const id of itemIds) {
    try {
      await redisService.cancelReminder(id);
    } catch (err) {
      logger.warn('Failed to cancel reminder', { itemId: id, error: err.message });
    }
  }
}

async function removeMember(projectId, userId, actor) {
  await access.assertCanManageProject(actor, projectId);
  if (!(await projectModel.isMember(projectId, userId))) {
    throw new NotFoundError(undefined, 'Member');
  }

  const unassignedItemIds = await withTransaction(async (client) => {
    const ids = await unassignUserInProject(client, projectId, userId);
    await client.query('DELETE FROM project_members WHERE project_id = $1 AND user_id = $2', [projectId, userId]);
    return ids;
  });

  await cancelReminders(unassignedItemIds);

  const project = await projectModel.findProjectById(projectId);
  const removed = await userModel.findUserById(userId);
  const removedName = removed ? removed.displayName || removed.email : 'A member';

  await auditLogModel.createAuditLog({
    actorId: actor.id,
    action: 'project.member_removed',
    entityType: 'project',
    entityId: projectId,
    metadata: { user_id: userId, unassigned_item_ids: unassignedItemIds },
  });

  await notificationService.createNotification({
    userId: project.pmId,
    title: `${removedName} was removed from ${project.name}`,
    message:
      unassignedItemIds.length > 0
        ? `${unassignedItemIds.length} open checklist item(s) are now unassigned and need a new tester.`
        : 'They had no open checklist items.',
    type: 'project_member_removed',
    relatedEntityType: 'project',
    relatedEntityId: projectId,
  });

  return { unassignedItemIds };
}

async function moveBrd(brdId, targetProjectId, actor) {
  const sourceProjectId = await access.assertAccessVia('projectIdForBrd', brdId, actor, { manage: true });
  await access.assertCanManageProject(actor, targetProjectId);
  if (sourceProjectId === targetProjectId) return { unassignedItemIds: [] };

  const unassignedItemIds = await withTransaction(async (client) => {
    // Assignees who aren't members of the target lose those items.
    const { rows } = await client.query(
      `UPDATE checklist_items ci SET assigned_to = NULL
       FROM checklists c
       WHERE ci.checklist_id = c.id AND c.brd_id = $1 AND ci.assigned_to IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM project_members m WHERE m.project_id = $2 AND m.user_id = ci.assigned_to)
       RETURNING ci.id`,
      [brdId, targetProjectId]
    );
    await client.query(
      `DELETE FROM checklist_group_users gu USING checklist_groups g, checklists c
       WHERE gu.group_id = g.id AND g.checklist_id = c.id AND c.brd_id = $1
         AND NOT EXISTS (SELECT 1 FROM project_members m WHERE m.project_id = $2 AND m.user_id = gu.user_id)`,
      [brdId, targetProjectId]
    );
    await client.query('UPDATE brds SET project_id = $1 WHERE id = $2', [targetProjectId, brdId]);
    return rows.map((r) => r.id);
  });

  await cancelReminders(unassignedItemIds);
  await auditLogModel.createAuditLog({
    actorId: actor.id,
    action: 'brd.moved',
    entityType: 'brd',
    entityId: brdId,
    metadata: { from: sourceProjectId, to: targetProjectId, unassigned_item_ids: unassignedItemIds },
  });
  return { unassignedItemIds };
}

module.exports = {
  createProject,
  listProjects,
  getProject,
  updateProject,
  changePm,
  listMembers,
  addMembers,
  removeMember,
  moveBrd,
};
