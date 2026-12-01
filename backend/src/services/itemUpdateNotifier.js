/**
 * Item Update Notifier
 *
 * When a PM changes the substance of an assigned checklist item
 * (description, BRD reference, due date):
 *   - the tester gets an in-app notice immediately;
 *   - a completed item goes back to pending (it needs retesting);
 *   - edits are coalesced per (item, tester) for 5 minutes and sent as ONE
 *     email with the net change (first "from" → last "to"). If the net change
 *     is empty (edited then reverted), no email is sent.
 *   - if Redis is unavailable, the email is sent immediately instead.
 */

const pool = require('../config/db');
const config = require('../config/env');
const redisService = require('./redisService');
const notificationService = require('./notificationService');
const userModel = require('../models/userModel');
const projectAccess = require('./projectAccess');
const { EMAIL_TYPES } = require('./emailTemplateService');
const logger = require('../utils/logger');

const WINDOW_SEC = 5 * 60;
const FIELD_LABELS = {
  description: 'Description',
  sourceAcReference: 'BRD reference',
  dueAt: 'Due date',
};
const FIELD_ORDER = Object.keys(FIELD_LABELS);

/** Merge a new delta into a pending payload: keep the first `from`, take the latest `to`. */
function mergePending(existing, delta) {
  const changes = { ...(existing ? existing.changes : {}) };
  for (const [field, { from, to }] of Object.entries(delta.changes)) {
    changes[field] = changes[field] ? { from: changes[field].from, to } : { from, to };
  }
  return {
    windowStart: existing ? existing.windowStart : Date.now(),
    changes,
    editorName: delta.editorName,
    revertedToPending: Boolean((existing && existing.revertedToPending) || delta.revertedToPending),
  };
}

/** Net changes as an ordered, labelled list; drops fields that ended where they started. */
function netChanges(changes) {
  return FIELD_ORDER.filter((f) => changes[f] && changes[f].from !== changes[f].to).map((f) => ({
    field: FIELD_LABELS[f],
    from: formatValue(f, changes[f].from),
    to: formatValue(f, changes[f].to),
  }));
}

function formatValue(field, value) {
  if (value === null || value === undefined || value === '') return '—';
  if (field === 'dueAt') {
    return new Date(value).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
  }
  return String(value);
}

async function projectNameForItem(itemId) {
  const projectId = await projectAccess.projectIdForItem(itemId);
  if (!projectId) return 'UAT Project';
  const { rows } = await pool.query('SELECT name FROM projects WHERE id = $1', [projectId]);
  return rows[0] ? rows[0].name : 'UAT Project';
}

async function sendItemUpdatedEmail({ itemId, assigneeId, payload }) {
  const changes = netChanges(payload.changes);
  if (changes.length === 0) return false;

  const assignee = await userModel.findUserById(assigneeId);
  const { rows } = await pool.query('SELECT description, assigned_to FROM checklist_items WHERE id = $1', [itemId]);
  if (!assignee || !rows[0] || rows[0].assigned_to !== assigneeId) return false;
  if (!(await projectAccess.canAccessProject(assignee, await projectAccess.projectIdForItem(itemId)))) return false;

  const projectName = await projectNameForItem(itemId);
  await notificationService.dispatchNotificationAndEmail({
    user: assignee,
    type: EMAIL_TYPES.CHECKLIST_ITEM_UPDATED,
    title: `Checklist item updated: ${projectName}`,
    relatedEntityType: 'checklist_item',
    relatedEntityId: itemId,
    idempotencyKey: `item_updated:${itemId}:${assigneeId}:${payload.windowStart}`,
    data: {
      projectName,
      checklistItemTitle: rows[0].description,
      changes,
      editorName: payload.editorName,
      revertedToPending: payload.revertedToPending,
      itemUrl: `${config.clientUrl}/dashboard/business-user`,
    },
  });
  return true;
}

/**
 * Called after a PM edit. `changed` is { field: { from, to } } for substantive fields.
 */
async function onItemEdited({ item, previousItem, changed, editor }) {
  const assigneeId = item.assignedTo;
  if (!assigneeId || !changed || Object.keys(changed).length === 0) return;

  const editorName = (editor && (editor.name || editor.displayName || editor.email)) || 'Your project manager';

  let revertedToPending = false;
  if (previousItem && previousItem.status === 'completed') {
    await pool.query(
      `UPDATE checklist_items SET status = 'pending', completed_at = NULL WHERE id = $1`,
      [item.id]
    );
    revertedToPending = true;
    const dueAt = item.dueAt || previousItem.dueAt;
    if (dueAt) {
      await redisService.scheduleReminder(item.id, Math.floor(new Date(dueAt).getTime() / 1000));
    }
  }

  const fieldsText = Object.keys(changed).map((f) => FIELD_LABELS[f].toLowerCase()).join(', ');
  await notificationService.createNotification({
    userId: assigneeId,
    title: 'A checklist item you own was updated',
    message: `${editorName} changed the ${fieldsText} of "${item.description}".${
      revertedToPending ? ' It needs to be retested.' : ''
    }`,
    type: EMAIL_TYPES.CHECKLIST_ITEM_UPDATED,
    relatedEntityType: 'checklist_item',
    relatedEntityId: item.id,
  });

  const delta = { changes: changed, editorName, revertedToPending };
  let existing = null;
  try {
    existing = await redisService.getItemUpdatePending(item.id, assigneeId);
  } catch (err) {
    existing = null;
  }
  const merged = mergePending(existing, delta);

  let queued = false;
  try {
    queued = await redisService.setItemUpdatePending(item.id, assigneeId, merged, WINDOW_SEC);
  } catch (err) {
    queued = false;
  }
  if (!queued) {
    // Redis unavailable: don't drop the email, send it now.
    await sendItemUpdatedEmail({ itemId: item.id, assigneeId, payload: merged });
  }
}

/**
 * Send emails for every coalescing window that has closed. Returns the number sent.
 */
async function flushDue(now = Date.now()) {
  let due = [];
  try {
    due = (await redisService.popDueItemUpdates(now)) || [];
  } catch (err) {
    logger.warn('Item update flush skipped', { error: err.message });
    return 0;
  }
  let sent = 0;
  for (const entry of due) {
    try {
      if (await sendItemUpdatedEmail(entry)) sent += 1;
    } catch (err) {
      logger.error('Item-updated email failed', { itemId: entry.itemId, error: err.message });
    }
  }
  return sent;
}

module.exports = { onItemEdited, flushDue, mergePending, netChanges };
