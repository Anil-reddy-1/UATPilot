/**
 * Checklist Lock — sign-off rules for changing a checklist.
 *
 * - Any approved sign-off   → checklist is locked; changes are rejected (409).
 * - A ready sign-off        → the change cancels it back to draft, with a reason,
 *                             and business owners are told why.
 * - Rejected / no sign-off  → changes are allowed.
 */

const pool = require('../config/db');
const auditLogModel = require('../models/auditLogModel');
const logger = require('../utils/logger');
const { ConflictError } = require('../utils/error');

async function findSignoffs(checklistId) {
  const { rows } = await pool.query(
    `SELECT id, status FROM signoffs WHERE checklist_id = $1 ORDER BY created_at DESC`,
    [checklistId]
  );
  return rows;
}

/**
 * Withdraw a ready sign-off: status → draft, keep the record with the reason.
 * No-op if the sign-off is no longer ready.
 */
async function cancelSignoff(signoffId, { actor = null, reason }) {
  const { rows } = await pool.query(
    `UPDATE signoffs SET status = 'draft', cancelled_reason = $2, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND status = 'ready'
     RETURNING *`,
    [signoffId, reason]
  );
  const signoff = rows[0];
  if (!signoff) return null;

  await auditLogModel.createAuditLog({
    actorId: actor ? actor.id : null,
    action: 'signoff.cancelled',
    entityType: 'signoff',
    entityId: signoffId,
    metadata: { checklistId: signoff.checklist_id, reason },
  });

  try {
    const notificationService = require('./notificationService');
    await notificationService.notifySignoffCancelled({
      signoffId,
      checklistId: signoff.checklist_id,
      reason,
    });
  } catch (err) {
    logger.error('Sign-off cancellation notification failed (non-blocking)', {
      signoffId,
      error: err.message,
    });
  }

  logger.info('Sign-off cancelled', { signoffId, reason });
  return signoff;
}

async function assertChecklistEditable(checklistId, { actor = null, reason }) {
  const signoffs = await findSignoffs(checklistId);
  if (signoffs.some((s) => s.status === 'approved')) {
    throw new ConflictError('Checklist is signed off');
  }
  const ready = signoffs.find((s) => s.status === 'ready');
  if (ready) {
    const cancelled = await cancelSignoff(ready.id, { actor, reason });
    if (!cancelled) {
      // It stopped being ready between our read and the cancel: re-check.
      const { rows } = await pool.query(`SELECT status FROM signoffs WHERE id = $1`, [ready.id]);
      if (rows[0] && rows[0].status === 'approved') {
        throw new ConflictError('Checklist is signed off');
      }
    }
  }
}

module.exports = { assertChecklistEditable, cancelSignoff };
