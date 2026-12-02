/**
 * Email Template Service
 * Renders consistent, responsive HTML emails and template parameters
 * for all UAT Coordination & Sign-Off workflows (A through I).
 */

const config = require('../config/env');

const EMAIL_TYPES = {
  UAT_ASSIGNMENT: 'uat_assignment',
  ASSIGNMENT_CONFIRMATION: 'assignment_confirmation',
  DEADLINE_REMINDER: 'deadline_reminder',
  URGENT_ESCALATION_USER: 'urgent_escalation_user',
  URGENT_ESCALATION_COORDINATOR: 'urgent_escalation_coordinator',
  ISSUE_REPORTED: 'issue_reported',
  JIRA_CREATED: 'jira_ticket_created',
  JIRA_SYNC_FAILED: 'jira_sync_failed',
  RETESTING_REQUIRED: 'retesting_required',
  SIGNOFF_READY: 'signoff_ready',
  SIGNOFF_DECISION: 'signoff_decision',
  SIGNOFF_CANCELLED: 'signoff_cancelled',
  CHECKLIST_ITEM_UPDATED: 'checklist_item_updated',
  DIRECT_MESSAGE: 'direct_message',
};

const CATEGORY_THEMES = {
  normal: {
    headerBg: 'linear-gradient(135deg, #4f46e5 0%, #3b82f6 100%)',
    accentColor: '#4f46e5',
    badgeBg: '#eef2ff',
    badgeText: '#3730a3',
    badgeLabel: 'Notification',
  },
  reminder: {
    headerBg: 'linear-gradient(135deg, #d97706 0%, #f59e0b 100%)',
    accentColor: '#d97706',
    badgeBg: '#fef3c7',
    badgeText: '#92400e',
    badgeLabel: 'Deadline Reminder',
  },
  urgent: {
    headerBg: 'linear-gradient(135deg, #b91c1c 0%, #ef4444 100%)',
    accentColor: '#dc2626',
    badgeBg: '#fee2e2',
    badgeText: '#991b1b',
    badgeLabel: 'Urgent Escalation',
  },
  issue: {
    headerBg: 'linear-gradient(135deg, #be123c 0%, #e11d48 100%)',
    accentColor: '#e11d48',
    badgeBg: '#ffe4e6',
    badgeText: '#9f1239',
    badgeLabel: 'UAT Issue Alert',
  },
  signoff: {
    headerBg: 'linear-gradient(135deg, #047857 0%, #10b981 100%)',
    accentColor: '#059669',
    badgeBg: '#d1fae5',
    badgeText: '#065f46',
    badgeLabel: 'Sign-Off Workflow',
  },
  signoffRejected: {
    headerBg: 'linear-gradient(135deg, #991b1b 0%, #dc2626 100%)',
    accentColor: '#dc2626',
    badgeBg: '#fee2e2',
    badgeText: '#991b1b',
    badgeLabel: 'Sign-Off Rejected',
  },
};

function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateTime(value) {
  if (!value) return 'Not specified';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

function renderDetailRows(rows, accentColor) {
  const items = rows
    .filter((r) => r && r.value !== undefined && r.value !== null && r.value !== '')
    .map(
      (r) => `
      <tr>
        <td style="padding: 8px 0; color: #6b7280; font-size: 13px; font-weight: 600; width: 38%; vertical-align: top;">${escapeHtml(r.label)}</td>
        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: ${r.bold ? '700' : '400'}; vertical-align: top;">${r.rawHtml ? r.value : escapeHtml(r.value)}</td>
      </tr>`
    )
    .join('');

  return `
    <div style="background-color: #f9fafb; border-left: 4px solid ${accentColor}; padding: 16px 20px; margin: 20px 0; border-radius: 6px;">
      <table role="presentation" style="width: 100%; border-collapse: collapse;">
        ${items}
      </table>
    </div>
  `;
}

function renderLayout({
  themeKey = 'normal',
  headerSubtitle,
  heading,
  greetingName,
  introHtml,
  detailRows = [],
  bodyHtml = '',
  ctaText,
  ctaUrl,
  footerNote,
}) {
  const theme = CATEGORY_THEMES[themeKey] || CATEGORY_THEMES.normal;
  const safeName = escapeHtml(greetingName || 'Team Member');
  const safeHeading = escapeHtml(heading);
  const safeSubtitle = escapeHtml(headerSubtitle || theme.badgeLabel);

  const ctaSection =
    ctaText && ctaUrl
      ? `
      <div style="text-align: center; margin: 28px 0 20px 0;">
        <a href="${escapeHtml(ctaUrl)}" style="display: inline-block; background: ${theme.headerBg}; color: #ffffff; text-decoration: none; padding: 13px 28px; border-radius: 6px; font-weight: 600; font-size: 15px;">${escapeHtml(ctaText)}</a>
      </div>
      <p style="margin: 0 0 16px 0; color: #6b7280; font-size: 12px; text-align: center; word-break: break-all;">
        Direct link: <a href="${escapeHtml(ctaUrl)}" style="color: ${theme.accentColor};">${escapeHtml(ctaUrl)}</a>
      </p>`
      : '';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeHeading}</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f3f4f6;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td style="padding: 32px 16px;">
        <table role="presentation" style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 10px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
          <tr>
            <td style="background: ${theme.headerBg}; padding: 26px 30px; text-align: center;">
              <h1 style="margin: 0; color: #ffffff; font-size: 22px; font-weight: 700; letter-spacing: 0.3px;">UATPilot</h1>
              <p style="margin: 6px 0 0 0; color: rgba(255,255,255,0.92); font-size: 13px;">${safeSubtitle}</p>
            </td>
          </tr>
          <tr>
            <td style="padding: 30px;">
              <span style="display: inline-block; background-color: ${theme.badgeBg}; color: ${theme.badgeText}; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; padding: 4px 10px; border-radius: 999px; margin-bottom: 12px;">
                ${escapeHtml(theme.badgeLabel)}
              </span>
              <h2 style="margin: 0 0 14px 0; color: #111827; font-size: 20px; font-weight: 700;">${safeHeading}</h2>
              <p style="margin: 0 0 14px 0; color: #374151; font-size: 15px; line-height: 1.6;">
                Hello ${safeName},
              </p>
              <div style="color: #374151; font-size: 15px; line-height: 1.6;">
                ${introHtml}
              </div>
              ${detailRows.length > 0 ? renderDetailRows(detailRows, theme.accentColor) : ''}
              ${bodyHtml}
              ${ctaSection}
            </td>
          </tr>
          <tr>
            <td style="background-color: #f9fafb; padding: 20px 30px; text-align: center; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0 0 6px 0; color: #6b7280; font-size: 12px;">
                Automated notification from <strong>UATPilot</strong> — AI-Powered UAT Coordination &amp; Sign-Off Assistant
              </p>
              <p style="margin: 0; color: #9ca3af; font-size: 11px;">
                ${escapeHtml(footerNote || 'Please do not reply directly to this automated email.')}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

function getConfiguredTemplateId(templateKey) {
  const id = config.brevo?.templates?.[templateKey];
  if (!id || String(id).trim() === '') return null;
  const parsed = parseInt(id, 10);
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Build email content & metadata for a specific workflow type.
 *
 * @param {string} type - One of EMAIL_TYPES
 * @param {Object} data - Workflow parameters
 * @returns {{ subject: string, htmlContent: string, templateId: number|null, params: Object, summaryMessage: string }}
 */
function buildEmail(type, data) {
  const clientUrl = config.clientUrl || 'http://localhost:5173';

  switch (type) {
    // A. UAT Assignment Email (to Business User)
    case EMAIL_TYPES.UAT_ASSIGNMENT: {
      const checklistUrl = data.checklistUrl || `${clientUrl}/dashboard/business-user`;
      const deadlineText = data.dueAt ? formatDateTime(data.dueAt) : 'Not set';
      const subject = `UAT Assignment: ${data.projectName} — ${data.checklistName}`;
      const params = {
        recipientName: data.recipientName,
        projectName: data.projectName,
        checklistName: data.checklistName,
        assignedCount: data.assignedCount,
        deadline: deadlineText,
        checklistUrl,
      };

      const htmlContent = renderLayout({
        themeKey: 'normal',
        headerSubtitle: 'UAT Assignment Notification',
        heading: 'New UAT Testing Assigned to You',
        greetingName: data.recipientName,
        introHtml: `<p style="margin:0 0 12px 0;">You have been assigned UAT checklist items for <strong>${escapeHtml(data.projectName)}</strong>. Please log in to UATPilot and begin testing.</p>`,
        detailRows: [
          { label: 'Project / BRD', value: data.projectName, bold: true },
          { label: 'UAT Cycle / Checklist', value: data.checklistName },
          { label: 'Assigned Items', value: `${data.assignedCount} item(s)`, bold: true },
          { label: 'UAT Deadline', value: deadlineText },
          ...(data.itemDescription ? [{ label: 'Item Preview', value: data.itemDescription }] : []),
        ],
        bodyHtml: `<p style="margin:0; color:#4b5563; font-size:14px; line-height:1.6;"><strong>Next Steps:</strong> Log in with your account, review each assigned acceptance criterion, record test evidence/comments, and update the status as you progress.</p>`,
        ctaText: 'Open Assigned Checklist',
        ctaUrl: checklistUrl,
        footerNote: 'You are receiving this email because UAT checklist items were assigned to you.',
      });

      return {
        subject,
        htmlContent,
        templateId: getConfiguredTemplateId('uatAssignment'),
        params,
        summaryMessage: `You have been assigned ${data.assignedCount} UAT item(s) for ${data.projectName} (${data.checklistName}).`,
      };
    }

    // B. Assignment Confirmation Email (to PM/BA Coordinator)
    case EMAIL_TYPES.ASSIGNMENT_CONFIRMATION: {
      const checklistUrl = data.checklistUrl || `${clientUrl}/checklist/${data.checklistId}/review`;
      const deadlineText = data.dueAt ? formatDateTime(data.dueAt) : 'Not set';
      const subject = `Assignment Confirmed: ${data.assignedCount} item(s) assigned to ${data.assigneeName} — ${data.projectName}`;
      const params = {
        recipientName: data.recipientName,
        projectName: data.projectName,
        assigneeName: data.assigneeName,
        assigneeEmail: data.assigneeEmail,
        assignedCount: data.assignedCount,
        deadline: deadlineText,
        assignmentStatus: data.assignmentStatus || 'Confirmed & Saved in Database',
        checklistUrl,
      };

      const htmlContent = renderLayout({
        themeKey: 'normal',
        headerSubtitle: 'Assignment Confirmation',
        heading: 'UAT Assignment Confirmation',
        greetingName: data.recipientName,
        introHtml: `<p style="margin:0 0 12px 0;">Your UAT assignment for <strong>${escapeHtml(data.projectName)}</strong> has been created and saved.</p>`,
        detailRows: [
          { label: 'Project / BRD', value: data.projectName, bold: true },
          { label: 'Assigned Business User', value: `${data.assigneeName}${data.assigneeEmail ? ` (${data.assigneeEmail})` : ''}` },
          { label: 'Assigned Items', value: `${data.assignedCount} item(s)` },
          { label: 'UAT Deadline', value: deadlineText },
          { label: 'Creation Status', value: params.assignmentStatus, bold: true },
        ],
        ctaText: 'Review Checklist Assignments',
        ctaUrl: checklistUrl,
        footerNote: 'Confirmation sent to the UAT Project Manager / Coordinator.',
      });

      return {
        subject,
        htmlContent,
        templateId: getConfiguredTemplateId('assignmentConfirmation'),
        params,
        summaryMessage: `Assigned ${data.assignedCount} item(s) in ${data.projectName} to ${data.assigneeName}.`,
      };
    }

    // C. Upcoming Deadline Reminder (<= 2 days, Not Started)
    case EMAIL_TYPES.DEADLINE_REMINDER: {
      const checklistUrl = data.checklistUrl || `${clientUrl}/dashboard/business-user`;
      const deadlineText = formatDateTime(data.dueAt);
      const subject = `UAT Deadline Reminder: ${data.pendingCount} pending item(s) due soon — ${data.projectName}`;
      const params = {
        recipientName: data.recipientName,
        projectName: data.projectName,
        pendingCount: data.pendingCount,
        deadline: deadlineText,
        checklistUrl,
      };

      const htmlContent = renderLayout({
        themeKey: 'reminder',
        headerSubtitle: 'UAT Deadline Reminder',
        heading: 'Upcoming UAT Deadline (2 Days or Less Remaining)',
        greetingName: data.recipientName,
        introHtml: `<p style="margin:0 0 12px 0;">This is a reminder that you have UAT checklist items in <strong>Not Started</strong> status approaching their deadline.</p>`,
        detailRows: [
          { label: 'Project / BRD', value: data.projectName, bold: true },
          { label: 'Checklist / Release', value: data.checklistName || data.projectName },
          { label: 'Pending (Not Started) Items', value: `${data.pendingCount} item(s)`, bold: true },
          { label: 'Deadline', value: deadlineText, bold: true },
        ],
        bodyHtml: `<p style="margin:0; color:#4b5563; font-size:14px; line-height:1.6;">Please complete your assigned testing before the deadline or report any blocking issues in UATPilot.</p>`,
        ctaText: 'Complete Pending Testing',
        ctaUrl: checklistUrl,
        footerNote: 'Reminder sent for UAT items not yet started within 2 days of deadline.',
      });

      return {
        subject,
        htmlContent,
        templateId: getConfiguredTemplateId('deadlineReminder'),
        params,
        summaryMessage: `Reminder: ${data.pendingCount} Not Started item(s) for ${data.projectName} are due by ${deadlineText}.`,
      };
    }

    // D1. Final-Day Urgent Escalation (Business User)
    case EMAIL_TYPES.URGENT_ESCALATION_USER: {
      const checklistUrl = data.checklistUrl || `${clientUrl}/dashboard/business-user`;
      const deadlineText = formatDateTime(data.dueAt);
      const subject = `URGENT: Final Day for UAT Testing — ${data.projectName}`;
      const params = {
        recipientName: data.recipientName,
        projectName: data.projectName,
        untouchedCount: data.untouchedCount,
        deadline: deadlineText,
        checklistUrl,
      };

      const htmlContent = renderLayout({
        themeKey: 'urgent',
        headerSubtitle: 'Urgent UAT Deadline Alert',
        heading: 'Final Day: Complete Pending UAT Testing Today',
        greetingName: data.recipientName,
        introHtml: `<p style="margin:0 0 12px 0; color:#991b1b; font-weight:600;">Today is the final day of the UAT deadline, and you still have untouched checklist items in <strong>Not Started</strong> status.</p>`,
        detailRows: [
          { label: 'Project / BRD', value: data.projectName, bold: true },
          { label: 'Untouched Items', value: `${data.untouchedCount} item(s)`, bold: true },
          { label: 'Final Deadline', value: deadlineText, bold: true },
        ],
        bodyHtml: `<p style="margin:0; color:#4b5563; font-size:14px; line-height:1.6;">Please complete your pending testing immediately before the deadline expires. Your coordinator has also been notified.</p>`,
        ctaText: 'Start Testing Now',
        ctaUrl: checklistUrl,
        footerNote: 'Urgent final-day UAT deadline escalation.',
      });

      return {
        subject,
        htmlContent,
        templateId: getConfiguredTemplateId('urgentEscalation'),
        params,
        summaryMessage: `URGENT: ${data.untouchedCount} Not Started item(s) for ${data.projectName} are due today (${deadlineText}).`,
      };
    }

    // D2. Final-Day Urgent Escalation (PM/Coordinator)
    case EMAIL_TYPES.URGENT_ESCALATION_COORDINATOR: {
      const checklistUrl = data.checklistUrl || `${clientUrl}/checklist/${data.checklistId}/review`;
      const deadlineText = formatDateTime(data.dueAt);
      const subject = `URGENT ESCALATION: ${data.untouchedCount} Untouched UAT Item(s) — ${data.projectName}`;
      const params = {
        recipientName: data.recipientName,
        projectName: data.projectName,
        assigneeName: data.assigneeName,
        assigneeEmail: data.assigneeEmail,
        untouchedCount: data.untouchedCount,
        deadline: deadlineText,
        outstandingStatus: 'Not Started (Untouched on Final Day)',
        checklistUrl,
      };

      const htmlContent = renderLayout({
        themeKey: 'urgent',
        headerSubtitle: 'Urgent UAT Deadline Alert — Coordinator Escalation',
        heading: 'Final-Day Escalation: Untouched UAT Items',
        greetingName: data.recipientName,
        introHtml: `<p style="margin:0 0 12px 0;">This is an automated final-day escalation. The following tester still has untouched UAT checklist items on the deadline day:</p>`,
        detailRows: [
          { label: 'Project / BRD', value: data.projectName, bold: true },
          { label: 'Assigned Tester', value: `${data.assigneeName}${data.assigneeEmail ? ` (${data.assigneeEmail})` : ''}` },
          { label: 'Untouched Checklist Items', value: `${data.untouchedCount} item(s)`, bold: true },
          { label: 'Deadline', value: deadlineText, bold: true },
          { label: 'Outstanding Status', value: 'Not Started — Action Required Today', bold: true },
        ],
        ctaText: 'View Checklist Progress',
        ctaUrl: checklistUrl,
        footerNote: 'Escalation alert sent to Project Manager / UAT Coordinator.',
      });

      return {
        subject,
        htmlContent,
        templateId: getConfiguredTemplateId('urgentEscalation'),
        params,
        summaryMessage: `Escalation: ${data.assigneeName} has ${data.untouchedCount} untouched item(s) due today for ${data.projectName}.`,
      };
    }

    // E. UAT Issue Reported Email (to PM/Coordinator)
    case EMAIL_TYPES.ISSUE_REPORTED: {
      const issueUrl = data.issueUrl || `${clientUrl}/dashboard/pm-ba/progress`;
      const reportedAtText = formatDateTime(data.reportedAt || new Date());
      const subject = `UAT Issue Reported: ${data.projectName} — ${data.checklistItemTitle}`;
      const params = {
        recipientName: data.recipientName,
        projectName: data.projectName,
        checklistItemTitle: data.checklistItemTitle,
        issueDescription: data.issueDescription,
        severity: data.severity,
        reporterName: data.reporterName,
        reportedAt: reportedAtText,
        issueUrl,
      };

      const htmlContent = renderLayout({
        themeKey: 'issue',
        headerSubtitle: 'UAT Issue Alert',
        heading: 'New UAT Issue Reported',
        greetingName: data.recipientName,
        introHtml: `<p style="margin:0 0 12px 0;">A Business User has marked a checklist item as <strong>Issue Found</strong> and submitted an issue report.</p>`,
        detailRows: [
          { label: 'Project / BRD', value: data.projectName, bold: true },
          { label: 'Checklist Item', value: data.checklistItemTitle },
          { label: 'Issue Description', value: data.issueDescription },
          { label: 'Severity', value: String(data.severity || 'medium').toUpperCase(), bold: true },
          { label: 'Reported By', value: data.reporterName },
          { label: 'Reported At', value: reportedAtText },
        ],
        ctaText: 'View Issue in UATPilot',
        ctaUrl: issueUrl,
        footerNote: 'Sent after the UAT issue was successfully persisted.',
      });

      return {
        subject,
        htmlContent,
        templateId: getConfiguredTemplateId('issueReported'),
        params,
        summaryMessage: `${data.reporterName} reported a ${data.severity} UAT issue on "${data.checklistItemTitle}" (${data.projectName}).`,
      };
    }

    // F. Jira Ticket Creation Confirmation (to Reporter & Coordinator)
    case EMAIL_TYPES.JIRA_CREATED: {
      const checklistUrl = data.checklistUrl || `${clientUrl}/dashboard/business-user`;
      const subject = `Jira Ticket Created (${data.jiraIssueKey}): ${data.issueTitle}`;
      const params = {
        recipientName: data.recipientName,
        issueTitle: data.issueTitle,
        jiraIssueKey: data.jiraIssueKey,
        jiraIssueUrl: data.jiraIssueUrl,
        issueStatus: data.issueStatus || 'Open',
        checklistUrl,
      };

      const htmlContent = renderLayout({
        themeKey: 'normal',
        headerSubtitle: 'Jira Issue Tracking Notification',
        heading: `Jira Ticket Created: ${data.jiraIssueKey}`,
        greetingName: data.recipientName,
        introHtml: `<p style="margin:0 0 12px 0;">A Jira ticket has been successfully created and linked to the reported UAT issue.</p>`,
        detailRows: [
          { label: 'UAT Issue Title', value: data.issueTitle, bold: true },
          { label: 'Jira Ticket ID', value: data.jiraIssueKey, bold: true },
          {
            label: 'Jira Ticket URL',
            value: `<a href="${escapeHtml(data.jiraIssueUrl)}" style="color:#4f46e5;">${escapeHtml(data.jiraIssueUrl)}</a>`,
            rawHtml: true,
          },
          { label: 'Issue Status', value: data.issueStatus || 'Open' },
          ...(data.projectName ? [{ label: 'Project / BRD', value: data.projectName }] : []),
        ],
        ctaText: 'View Checklist Item',
        ctaUrl: checklistUrl,
        footerNote: 'Jira confirmation sent only after Jira API verified ticket creation.',
      });

      return {
        subject,
        htmlContent,
        templateId: getConfiguredTemplateId('jiraCreated'),
        params,
        summaryMessage: `Jira ticket ${data.jiraIssueKey} created for UAT issue "${data.issueTitle}".`,
      };
    }

    // F (Failure). Jira Ticket Creation Failure Alert (to Coordinator)
    case EMAIL_TYPES.JIRA_SYNC_FAILED: {
      const issueUrl = data.issueUrl || `${clientUrl}/dashboard/pm-ba/progress`;
      const subject = `Action Required: Jira Ticket Creation Failed — ${data.projectName}`;
      const params = {
        recipientName: data.recipientName,
        projectName: data.projectName,
        issueTitle: data.issueTitle,
        errorMessage: data.errorMessage || 'Jira API request failed',
        issueUrl,
      };

      const htmlContent = renderLayout({
        themeKey: 'issue',
        headerSubtitle: 'Jira Integration Alert',
        heading: 'Jira Ticket Creation Failed (Saved Locally)',
        greetingName: data.recipientName,
        introHtml: `<p style="margin:0 0 12px 0;">A UAT issue was saved locally, but <strong>automatic Jira ticket creation failed</strong>. No Jira ticket was created.</p>`,
        detailRows: [
          { label: 'Project / BRD', value: data.projectName, bold: true },
          { label: 'UAT Issue', value: data.issueTitle },
          { label: 'Sync Status', value: 'FAILED — Retry Required', bold: true },
          { label: 'Error Details', value: params.errorMessage },
        ],
        ctaText: 'Review Failed Sync in UATPilot',
        ctaUrl: issueUrl,
        footerNote: 'Administrator/Coordinator can retry Jira sync from the platform.',
      });

      return {
        subject,
        htmlContent,
        templateId: null,
        params,
        summaryMessage: `Jira ticket creation failed for issue "${data.issueTitle}" (${data.projectName}). Manual retry required.`,
      };
    }

    // G. Retesting Notification (to Original Assigned Business User)
    case EMAIL_TYPES.RETESTING_REQUIRED: {
      const checklistUrl = data.checklistUrl || `${clientUrl}/dashboard/business-user`;
      const subject = `UAT Retesting Required: ${data.projectName} (${data.jiraIssueKey})`;
      const params = {
        recipientName: data.recipientName,
        projectName: data.projectName,
        checklistItemTitle: data.checklistItemTitle,
        issueSummary: data.issueSummary,
        jiraIssueKey: data.jiraIssueKey,
        jiraIssueUrl: data.jiraIssueUrl,
        checklistUrl,
      };

      const htmlContent = renderLayout({
        themeKey: 'normal',
        headerSubtitle: 'UAT Retesting Request',
        heading: 'Issue Resolved in Jira — Retesting Required',
        greetingName: data.recipientName,
        introHtml: `<p style="margin:0 0 12px 0;">The linked Jira ticket for your UAT checklist item has been marked resolved. Please retest the item and update its status in UATPilot.</p>`,
        detailRows: [
          { label: 'Project / BRD', value: data.projectName, bold: true },
          { label: 'Checklist Item', value: data.checklistItemTitle },
          { label: 'Issue Summary', value: data.issueSummary },
          { label: 'Jira Ticket ID', value: data.jiraIssueKey, bold: true },
          {
            label: 'Jira Ticket URL',
            value: `<a href="${escapeHtml(data.jiraIssueUrl)}" style="color:#4f46e5;">${escapeHtml(data.jiraIssueUrl)}</a>`,
            rawHtml: true,
          },
        ],
        bodyHtml: `<p style="margin:0; color:#4b5563; font-size:14px; line-height:1.6;"><strong>Important:</strong> Resolving the Jira ticket does <strong>not</strong> automatically mark this checklist item as Passed. Please retest and manually mark it Completed (Passed) if everything works as expected.</p>`,
        ctaText: 'Retest Checklist Item',
        ctaUrl: checklistUrl,
        footerNote: 'Human verification is required before marking this UAT item Passed.',
      });

      return {
        subject,
        htmlContent,
        templateId: getConfiguredTemplateId('retesting'),
        params,
        summaryMessage: `Jira issue ${data.jiraIssueKey} was resolved. Please retest "${data.checklistItemTitle}" for ${data.projectName}.`,
      };
    }

    // H. Final Sign-Off Ready Email (to Business Owner & Coordinator)
    case EMAIL_TYPES.SIGNOFF_READY: {
      const signoffUrl = data.signoffUrl || `${clientUrl}/dashboard/business-owner/signoff/${data.signoffId}`;
      const subject = `UAT Sign-Off Pending Approval: ${data.projectName}`;
      const params = {
        recipientName: data.recipientName,
        projectName: data.projectName,
        completionStatus: data.completionStatus || 'All Checklist Items Passed — Ready for Human Sign-Off',
        totalItems: data.totalItems,
        passedItems: data.passedItems,
        signoffUrl,
      };

      const htmlContent = renderLayout({
        themeKey: 'signoff',
        headerSubtitle: 'UAT Sign-Off Pending Approval',
        heading: 'UAT Sign-Off Summary Ready for Review',
        greetingName: data.recipientName,
        introHtml: `<p style="margin:0 0 12px 0;">Every checklist item in <strong>${escapeHtml(data.projectName)}</strong> has reached <strong>Passed</strong> and the AI-assisted sign-off summary has been generated.</p>`,
        detailRows: [
          { label: 'Project / Release', value: data.projectName, bold: true },
          { label: 'UAT Completion Status', value: params.completionStatus, bold: true },
          { label: 'Total Checklist Items', value: String(data.totalItems) },
          { label: 'Passed Item Count', value: `${data.passedItems} of ${data.totalItems}`, bold: true },
        ],
        bodyHtml: `
          <div style="background-color:#ecfdf5; border:1px solid #a7f3d0; padding:14px 16px; border-radius:6px; margin:16px 0;">
            <p style="margin:0; color:#065f46; font-size:14px; line-height:1.5;">
              <strong>Human Approval Required:</strong> UATPilot does <strong>not</strong> automatically approve or sign off on any project.
              ${data.isBusinessOwner ? 'Please review the sign-off summary and explicitly record your Approve or Reject decision in UATPilot.' : 'The summary is now awaiting Business Owner review and approval.'}
            </p>
          </div>
        `,
        ctaText: data.isBusinessOwner ? 'Review & Approve / Reject Sign-Off' : 'View Sign-Off Summary',
        ctaUrl: signoffUrl,
        footerNote: 'Final release approval requires explicit Business Owner sign-off (BR-002).',
      });

      return {
        subject,
        htmlContent,
        templateId: getConfiguredTemplateId('signoffReady'),
        params,
        summaryMessage: `Sign-off summary generated for ${data.projectName} (${data.passedItems}/${data.totalItems} Passed). Ready for Business Owner approval.`,
      };
    }

    // I. Sign-Off Decision Email (to PM/Coordinator)
    case EMAIL_TYPES.SIGNOFF_DECISION: {
      const isApproved = String(data.decision).toLowerCase() === 'approved';
      const decisionLabel = isApproved ? 'Approved' : 'Rejected';
      const signoffUrl = data.signoffUrl || `${clientUrl}/dashboard/pm-ba/signoff/${data.signoffId}`;
      const decidedAtText = formatDateTime(data.decidedAt || new Date());
      const subject = `Sign-Off ${decisionLabel}: ${data.projectName}`;
      const params = {
        recipientName: data.recipientName,
        projectName: data.projectName,
        decision: decisionLabel,
        deciderName: data.deciderName,
        decidedAt: decidedAtText,
        comments: data.comments || (isApproved ? 'Approved by Business Owner' : 'No comments provided'),
        signoffUrl,
      };

      const htmlContent = renderLayout({
        themeKey: isApproved ? 'signoff' : 'signoffRejected',
        headerSubtitle: 'Sign-Off Decision Notification',
        heading: `UAT Sign-Off ${decisionLabel}`,
        greetingName: data.recipientName,
        introHtml: `<p style="margin:0 0 12px 0;">The Business Owner has recorded a final sign-off decision for <strong>${escapeHtml(data.projectName)}</strong>.</p>`,
        detailRows: [
          { label: 'Project / Release', value: data.projectName, bold: true },
          { label: 'Decision', value: decisionLabel, bold: true },
          { label: 'Business Owner', value: data.deciderName },
          { label: 'Decision Timestamp', value: decidedAtText },
          ...(data.comments ? [{ label: isApproved ? 'Comments' : 'Rejection Reason', value: data.comments }] : []),
        ],
        ctaText: 'View Sign-Off Record',
        ctaUrl: signoffUrl,
        footerNote: 'Official UAT sign-off decision notification.',
      });

      return {
        subject,
        htmlContent,
        templateId: getConfiguredTemplateId('signoffDecision'),
        params,
        summaryMessage: `UAT sign-off for ${data.projectName} was ${decisionLabel} by ${data.deciderName}.`,
      };
    }

    // J. Sign-Off Withdrawn (to Business Owners)
    case EMAIL_TYPES.SIGNOFF_CANCELLED: {
      const signoffUrl = data.signoffUrl || `${clientUrl}/dashboard/business-owner/signoffs`;
      const subject = `Sign-Off Withdrawn: ${data.projectName}`;
      const params = {
        recipientName: data.recipientName,
        projectName: data.projectName,
        reason: data.reason,
        signoffUrl,
      };
      const htmlContent = renderLayout({
        themeKey: 'signoffRejected',
        headerSubtitle: 'Sign-Off Withdrawn',
        heading: 'A pending sign-off was withdrawn',
        greetingName: data.recipientName,
        introHtml: `<p style="margin:0 0 12px 0;">The sign-off for <strong>${escapeHtml(data.projectName)}</strong> is no longer waiting for your decision because the checklist changed.</p>`,
        detailRows: [
          { label: 'Project / Release', value: data.projectName, bold: true },
          { label: 'Reason', value: data.reason, bold: true },
        ],
        bodyHtml: '<p style="margin:12px 0 0 0;">A fresh sign-off summary will be generated once every item is passed again and no issues are open.</p>',
        ctaText: 'View Sign-Offs',
        ctaUrl: signoffUrl,
        footerNote: 'You do not need to take any action right now.',
      });
      return {
        subject,
        htmlContent,
        templateId: getConfiguredTemplateId('signoffCancelled'),
        params,
        summaryMessage: `Sign-off for ${data.projectName} was withdrawn: ${data.reason}`,
      };
    }

    // K. Checklist Item Updated (to the assigned tester)
    case EMAIL_TYPES.CHECKLIST_ITEM_UPDATED: {
      const itemUrl = data.itemUrl || `${clientUrl}/dashboard/business-user`;
      const changes = Array.isArray(data.changes) ? data.changes : [];
      const subject = `Checklist item updated: ${data.checklistItemTitle}`;
      const params = {
        recipientName: data.recipientName,
        projectName: data.projectName,
        checklistItemTitle: data.checklistItemTitle,
        editorName: data.editorName,
        changes,
        revertedToPending: Boolean(data.revertedToPending),
        itemUrl,
      };
      const changeRows = changes
        .map(
          (c) => `<tr>
            <td style="padding:8px 10px; border-bottom:1px solid #e5e7eb; font-weight:600; color:#374151; vertical-align:top;">${escapeHtml(c.field)}</td>
            <td style="padding:8px 10px; border-bottom:1px solid #e5e7eb; color:#9ca3af; text-decoration:line-through; vertical-align:top;">${escapeHtml(c.from)}</td>
            <td style="padding:8px 10px; border-bottom:1px solid #e5e7eb; color:#111827; vertical-align:top;">${escapeHtml(c.to)}</td>
          </tr>`
        )
        .join('');
      const htmlContent = renderLayout({
        themeKey: 'normal',
        headerSubtitle: 'Checklist Item Updated',
        heading: 'A checklist item you own has changed',
        greetingName: data.recipientName,
        introHtml: `<p style="margin:0 0 12px 0;"><strong>${escapeHtml(data.editorName || 'Your project manager')}</strong> updated <strong>${escapeHtml(data.checklistItemTitle)}</strong> in <strong>${escapeHtml(data.projectName)}</strong>.</p>`,
        detailRows: [{ label: 'Project', value: data.projectName, bold: true }],
        bodyHtml: `
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse; margin:12px 0; font-size:14px;">
            <tr>
              <th align="left" style="padding:8px 10px; background:#f9fafb; color:#6b7280; font-size:12px; text-transform:uppercase;">Field</th>
              <th align="left" style="padding:8px 10px; background:#f9fafb; color:#6b7280; font-size:12px; text-transform:uppercase;">Was</th>
              <th align="left" style="padding:8px 10px; background:#f9fafb; color:#6b7280; font-size:12px; text-transform:uppercase;">Now</th>
            </tr>
            ${changeRows}
          </table>
          ${data.revertedToPending
            ? '<div style="background-color:#fef3c7; border:1px solid #fcd34d; padding:12px 14px; border-radius:6px; margin:12px 0;"><p style="margin:0; color:#92400e; font-size:14px;"><strong>Please retest:</strong> you had marked this item as passed, so it has been moved back to pending.</p></div>'
            : ''}
        `,
        ctaText: 'Open My Checklist',
        ctaUrl: itemUrl,
        footerNote: 'Several quick edits are combined into one email.',
      });
      return {
        subject,
        htmlContent,
        templateId: getConfiguredTemplateId('checklistItemUpdated'),
        params,
        summaryMessage: `${data.editorName || 'Your PM'} updated "${data.checklistItemTitle}" (${changes.map((c) => c.field).join(', ')}).${data.revertedToPending ? ' Please retest.' : ''}`,
      };
    }

    // Z. Direct message from one UATPilot user to another
    case EMAIL_TYPES.DIRECT_MESSAGE: {
      const senderLabel = data.senderRole ? `${data.senderName} (${data.senderRole})` : data.senderName;
      const bodyHtml = `<div style="margin:16px 0; padding:16px 20px; background:#f9fafb; border-radius:6px; color:#111827; font-size:15px; line-height:1.6;">${escapeHtml(data.body).replace(/\r?\n/g, '<br>')}</div>`;
      const htmlContent = renderLayout({
        themeKey: 'normal',
        headerSubtitle: 'Message from a UATPilot user',
        heading: data.subject,
        greetingName: data.recipientName,
        introHtml: `<p style="margin:0 0 12px 0;"><strong>${escapeHtml(senderLabel)}</strong> sent you a message through UATPilot.</p>`,
        bodyHtml,
        ctaText: 'Open UATPilot',
        ctaUrl: clientUrl,
        footerNote: `Reply to this email to answer ${data.senderName} directly.`,
      });
      return {
        subject: data.subject,
        htmlContent,
        templateId: null,
        params: {},
        summaryMessage: `${data.senderName}: ${data.subject}`,
      };
    }

    default:
      throw new Error(`Unsupported email notification type: ${type}`);
  }
}

module.exports = {
  EMAIL_TYPES,
  buildEmail,
  escapeHtml,
  formatDateTime,
};
