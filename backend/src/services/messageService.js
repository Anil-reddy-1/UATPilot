/**
 * User-to-user email messages.
 *
 * Anyone can email people they share a project with, plus any admin.
 * Admins can email everyone. Each recipient gets their own email (so
 * addresses aren't exposed to each other) with Reply-To set to the sender.
 */

const pool = require('../config/db');
const emailService = require('./emailService');
const { EMAIL_TYPES } = require('./emailTemplateService');
const auditLogModel = require('../models/auditLogModel');
const { BadRequestError, ForbiddenError } = require('../utils/error');
const logger = require('../utils/logger');

const MAX_RECIPIENTS = 25;
const MAX_SUBJECT = 150;
const MAX_BODY = 5000;

const ROLE_LABELS = {
  admin: 'Admin',
  pm_ba: 'PM / BA',
  business_owner: 'Business owner',
  business_user: 'Business user',
};

/**
 * Users `user` may email, with the projects they share.
 * @returns {Promise<Array<{id, email, displayName, role, sharedProjects: Array<{id, name}>}>>}
 */
async function listRecipients(user) {
  const isAdmin = user.role === 'admin';
  const result = await pool.query(
    `WITH my_projects AS (
       SELECT id FROM projects WHERE pm_id = $1
       UNION SELECT project_id FROM project_members WHERE user_id = $1
     ),
     peers AS (
       SELECT p.pm_id AS user_id, p.id AS project_id FROM projects p WHERE p.id IN (SELECT id FROM my_projects)
       UNION SELECT pm.user_id, pm.project_id FROM project_members pm WHERE pm.project_id IN (SELECT id FROM my_projects)
     )
     SELECT u.id, u.email, u.display_name, u.role,
            COALESCE(
              json_agg(json_build_object('id', pr.id, 'name', pr.name) ORDER BY pr.name)
                FILTER (WHERE pr.id IS NOT NULL),
              '[]'
            ) AS shared_projects
     FROM users u
     LEFT JOIN peers ON peers.user_id = u.id
     LEFT JOIN projects pr ON pr.id = peers.project_id
     WHERE u.id <> $1
       AND ($2::boolean OR u.role = 'admin' OR peers.user_id IS NOT NULL)
     GROUP BY u.id
     ORDER BY u.role, COALESCE(u.display_name, u.email)`,
    [user.id, isAdmin]
  );
  return result.rows.map((r) => ({
    id: r.id,
    email: r.email,
    displayName: r.display_name || r.email,
    role: r.role,
    sharedProjects: r.shared_projects,
  }));
}

function validate({ recipientIds, subject, body }, senderId) {
  if (!Array.isArray(recipientIds) || recipientIds.length === 0) {
    throw new BadRequestError('Choose at least one recipient');
  }
  const unique = [...new Set(recipientIds.map(String))];
  if (unique.length > MAX_RECIPIENTS) throw new BadRequestError(`You can email up to ${MAX_RECIPIENTS} people at once`);
  if (unique.includes(senderId)) throw new BadRequestError("You can't email yourself");

  const cleanSubject = typeof subject === 'string' ? subject.trim().replace(/[\r\n]+/g, ' ') : '';
  const cleanBody = typeof body === 'string' ? body.trim() : '';
  if (!cleanSubject) throw new BadRequestError('Add a subject');
  if (cleanSubject.length > MAX_SUBJECT) throw new BadRequestError(`Subjects can be up to ${MAX_SUBJECT} characters`);
  if (!cleanBody) throw new BadRequestError('Write a message');
  if (cleanBody.length > MAX_BODY) throw new BadRequestError(`Messages can be up to ${MAX_BODY} characters`);
  return { recipientIds: unique, subject: cleanSubject, body: cleanBody };
}

/**
 * Email the chosen users. Recipients the sender can't reach are refused as a
 * whole (403) before anything is sent.
 * @returns {Promise<{ sent: number, failed: number, results: Array }>}
 */
async function sendMessage(user, input) {
  const { recipientIds, subject, body } = validate(input, user.id);

  const reachable = new Map((await listRecipients(user)).map((r) => [r.id, r]));
  const recipients = recipientIds.map((id) => reachable.get(id));
  if (recipients.some((r) => !r)) {
    throw new ForbiddenError('You can only email people who share a project with you, or an admin');
  }

  const sender = (await pool.query('SELECT email, display_name, role FROM users WHERE id = $1', [user.id])).rows[0];
  const senderName = sender?.display_name || sender?.email || 'A UATPilot user';

  const results = [];
  for (const recipient of recipients) {
    const { rows } = await pool.query(
      `INSERT INTO user_messages (sender_id, recipient_id, recipient_email, subject, body)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [user.id, recipient.id, recipient.email, subject, body]
    );
    const messageId = rows[0].id;

    const outcome = await emailService.sendTemplatedEmail({
      type: EMAIL_TYPES.DIRECT_MESSAGE,
      to: recipient.email,
      toName: recipient.displayName,
      data: { subject, body, senderName, senderRole: ROLE_LABELS[sender?.role] || null },
      replyTo: sender?.email ? { email: sender.email, name: senderName } : null,
      queueOnFailure: false,
    });

    await pool.query(
      `UPDATE user_messages SET delivery_status = $2, brevo_message_id = $3, error_details = $4 WHERE id = $1`,
      [messageId, outcome.success ? 'sent' : 'failed', outcome.messageId || null, outcome.success ? null : outcome.error || 'Unknown error']
    );
    results.push({ recipientId: recipient.id, status: outcome.success ? 'sent' : 'failed', error: outcome.success ? null : outcome.error });
  }

  const sentCount = results.filter((r) => r.status === 'sent').length;
  await auditLogModel.createAuditLog({
    actorId: user.id,
    action: 'message.sent',
    entityType: 'user',
    entityId: user.id,
    metadata: {
      subject,
      recipient_ids: recipientIds,
      recipient_count: recipientIds.length,
      sent: sentCount,
      failed: results.length - sentCount,
    },
  });
  logger.info('User message sent', { senderId: user.id, recipients: recipientIds.length, sent: sentCount });

  return { sent: sentCount, failed: results.length - sentCount, results };
}

/** The sender's own messages, newest first. */
async function listSent(user, { limit = 50 } = {}) {
  const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
  const { rows } = await pool.query(
    `SELECT m.*, u.display_name AS recipient_name, u.role AS recipient_role
     FROM user_messages m
     LEFT JOIN users u ON u.id = m.recipient_id
     WHERE m.sender_id = $1
     ORDER BY m.created_at DESC, m.id DESC
     LIMIT $2`,
    [user.id, safeLimit]
  );
  return rows.map((r) => ({
    id: r.id,
    subject: r.subject,
    body: r.body,
    deliveryStatus: r.delivery_status,
    error: r.error_details,
    createdAt: r.created_at,
    recipient: {
      id: r.recipient_id,
      email: r.recipient_email,
      displayName: r.recipient_name || r.recipient_email,
      role: r.recipient_role || null,
    },
  }));
}

module.exports = { listRecipients, sendMessage, listSent, MAX_RECIPIENTS, MAX_SUBJECT, MAX_BODY };
