/**
 * Comprehensive Unit Tests for Brevo Email Integration & All 9 Notification Workflows (A–I)
 */

jest.mock('../../src/config/db', () => ({
  query: jest.fn(),
}));
jest.mock('../../src/config/brevo', () => ({
  isBrevoConfigured: jest.fn().mockReturnValue(true),
  getSender: jest.fn().mockReturnValue({ name: 'UATPilot', email: 'noreply@uatpilot.app' }),
  sendTransactionalEmail: jest.fn(),
  verifyConnection: jest.fn().mockResolvedValue(true),
}));
jest.mock('../../src/models/notificationModel');
// Sign-off lock and project membership are covered by integration tests
jest.mock("../../src/services/checklistLock", () => ({
  assertChecklistEditable: async () => {},
  cancelSignoff: async () => null,
}));
jest.mock('../../src/models/projectModel', () => ({ isMember: async () => true }));
jest.mock('../../src/services/projectAccess', () => ({
  ...jest.requireActual('../../src/services/projectAccess'),
  projectIdForChecklist: async () => 'project-1',
  projectIdForBrd: async () => 'project-1',
}));
jest.mock('../../src/models/userModel');
jest.mock('../../src/models/checklistModel');
jest.mock('../../src/models/checklistGroupModel');
jest.mock('../../src/models/brdModel');
jest.mock('../../src/models/issueModel');
jest.mock('../../src/models/signoffModel');
jest.mock('../../src/models/auditLogModel', () => ({
  createAuditLog: jest.fn().mockResolvedValue({ id: 'audit-1' }),
}));
jest.mock('../../src/services/jiraService', () => ({
  createJiraIssue: jest.fn(),
  mapJiraStatusToInternal: jest.fn(),
}));
jest.mock('../../src/services/geminiService', () => ({
  getModelName: jest.fn().mockReturnValue('gemini-2.5-flash'),
  generateFreeform: jest.fn().mockResolvedValue('All UAT items passed and issues resolved.'),
}));
jest.mock('../../src/services/redisService', () => ({
  isRedisAvailable: jest.fn().mockReturnValue(true),
  getClient: jest.fn(),
  scheduleReminder: jest.fn().mockResolvedValue(true),
  cancelReminder: jest.fn().mockResolvedValue(true),
  getDueReminders: jest.fn().mockResolvedValue([]),
  incrementReminderFailureCount: jest.fn().mockResolvedValue(1),
  clearReminderFailureCount: jest.fn().mockResolvedValue(true),
}));
jest.mock('../../src/utils/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
}));

const pool = require('../../src/config/db');
const brevoConfig = require('../../src/config/brevo');
const config = require('../../src/config/env');
const notificationModel = require('../../src/models/notificationModel');
const userModel = require('../../src/models/userModel');
const checklistModel = require('../../src/models/checklistModel');
const checklistGroupModel = require('../../src/models/checklistGroupModel');
const brdModel = require('../../src/models/brdModel');
const issueModel = require('../../src/models/issueModel');
const signoffModel = require('../../src/models/signoffModel');
const jiraService = require('../../src/services/jiraService');
const redisService = require('../../src/services/redisService');

const emailService = require('../../src/services/emailService');
const notificationService = require('../../src/services/notificationService');
const checklistService = require('../../src/services/checklistService');
const checklistGroupService = require('../../src/services/checklistGroupService');
const issueService = require('../../src/services/issueService');
const signoffService = require('../../src/services/signoffService');
const reminderService = require('../../src/services/reminderService');
const geminiService = require('../../src/services/geminiService');

describe('BREVO Email & Notification Workflows (A-I)', () => {
  const pmUser = {
    id: 'user-pm-1',
    email: 'pm@example.com',
    displayName: 'Priya PM',
    role: 'pm_ba',
  };
  const businessUser = {
    id: 'user-bu-1',
    email: 'tester@example.com',
    displayName: 'Alex Tester',
    role: 'business_user',
  };
  const businessOwner = {
    id: 'user-bo-1',
    email: 'owner@example.com',
    displayName: 'Morgan Owner',
    role: 'business_owner',
  };

  let redisList;
  let mockRedisClient;

  beforeEach(() => {
    jest.clearAllMocks();
    geminiService.getModelName.mockReturnValue('gemini-2.5-flash');
    geminiService.generateFreeform.mockResolvedValue('All UAT items passed and issues resolved.');
    config.brevo.retryBaseDelayMs = 0; // Fast retries in unit tests
    config.brevo.maxRetries = 3;
    config.jira.baseUrl = 'https://jira.example.com';

    redisList = [];
    mockRedisClient = {
      rPush: jest.fn(async (_k, val) => {
        redisList.push(val);
        return redisList.length;
      }),
      lPop: jest.fn(async () => (redisList.length > 0 ? redisList.shift() : null)),
    };
    redisService.isRedisAvailable.mockReturnValue(true);
    redisService.getClient.mockReturnValue(mockRedisClient);

    brevoConfig.isBrevoConfigured.mockReturnValue(true);
    brevoConfig.getSender.mockReturnValue({ name: 'UATPilot', email: 'noreply@uatpilot.app' });
    brevoConfig.sendTransactionalEmail.mockResolvedValue({ messageId: '<msg-123@brevo>' });

    let notifCounter = 0;
    notificationModel.createNotification.mockImplementation(async (data) => {
      notifCounter += 1;
      const row = { id: `notif-${notifCounter}`, ...data };
      if (data.idempotencyKey) {
        return { notification: row, created: true };
      }
      return row;
    });
    notificationModel.updateNotificationDelivery.mockImplementation(async (id, patch) => ({
      id,
      ...patch,
    }));

    // Recipients are project-based: the project PM is the coordinator and
    // business owners are project members. Route those queries by SQL.
    pool.query.mockImplementation(async (sql) => {
      const text = String(sql);
      if (text.includes('JOIN users u ON u.id = p.pm_id')) {
        return { rows: [{ id: pmUser.id, email: pmUser.email, display_name: pmUser.displayName, role: 'pm_ba' }] };
      }
      if (text.includes('project_members m JOIN users u') && text.includes('business_owner')) {
        return { rows: [{ id: businessOwner.id, email: businessOwner.email, display_name: businessOwner.displayName, role: 'business_owner' }] };
      }
      return { rows: [] };
    });

    userModel.findUserById.mockImplementation(async (id) => {
      if (id === pmUser.id) return pmUser;
      if (id === businessUser.id) return businessUser;
      if (id === businessOwner.id) return businessOwner;
      return null;
    });

    brdModel.findBrdById.mockResolvedValue({
      id: 'brd-1',
      title: 'Claims Portal Modernization',
      releaseName: 'Release 2026.1',
      uploadedBy: pmUser.id,
    });

    checklistModel.findChecklistById.mockResolvedValue({
      id: 'checklist-1',
      brdId: 'brd-1',
      releaseName: 'Release 2026.1',
      status: 'active',
      brd: { id: 'brd-1', title: 'Claims Portal Modernization', uploadedBy: pmUser.id },
    });
  });

  // Workflows A & B
  test('A & B: assigning checklist item sends Assignment email to Business User and Confirmation to Coordinator', async () => {
    const dueAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
    checklistModel.findChecklistItemById.mockResolvedValue({
      id: 'item-1',
      checklistId: 'checklist-1',
      description: 'Verify claim submission confirmation screen',
      assignedTo: null,
      status: 'pending',
    });
    checklistModel.updateChecklistItem.mockResolvedValue({
      id: 'item-1',
      checklistId: 'checklist-1',
      description: 'Verify claim submission confirmation screen',
      assignedTo: businessUser.id,
      dueAt,
      status: 'pending',
      updatedAt: new Date().toISOString(),
    });
    checklistModel.findChecklistItems.mockResolvedValue([
      { id: 'item-1', assignedTo: businessUser.id },
      { id: 'item-2', assignedTo: businessUser.id },
    ]);

    const result = await checklistService.assignChecklistItem('item-1', businessUser.id, pmUser.id);
    expect(result.assignedTo).toBe(businessUser.id);

    expect(brevoConfig.sendTransactionalEmail).toHaveBeenCalledTimes(2);
    const [userEmailCall, coordEmailCall] = brevoConfig.sendTransactionalEmail.mock.calls;

    // A: Business User Assignment Email
    expect(userEmailCall[0].to[0].email).toBe(businessUser.email);
    expect(userEmailCall[0].subject).toContain('Claims Portal Modernization');
    expect(userEmailCall[0].htmlContent).toContain('Hello Alex Tester');
    expect(userEmailCall[0].htmlContent).toContain('2 item(s)');
    expect(userEmailCall[0].htmlContent).toContain('/dashboard/business-user?checklist=checklist-1');

    // B: Coordinator Confirmation Email
    expect(coordEmailCall[0].to[0].email).toBe(pmUser.email);
    expect(coordEmailCall[0].subject).toContain('Assignment Confirmed');
    expect(coordEmailCall[0].htmlContent).toContain('Alex Tester');
    expect(coordEmailCall[0].htmlContent).toContain('Confirmed &amp; Saved');
  });

  test('B (Group bulk assign): bulkAssignGroupToUsers triggers assignment & confirmation emails', async () => {
    checklistGroupModel.findGroupById.mockResolvedValue({
      id: 'group-1',
      checklistId: 'checklist-1',
      name: 'Billing Team',
    });
    checklistGroupModel.getGroupUsers.mockResolvedValue([{ id: businessUser.id }]);
    checklistGroupModel.getGroupItems.mockResolvedValue([
      { id: 'item-1', dueAt: new Date(Date.now() + 72 * 3600 * 1000).toISOString() },
      { id: 'item-2', dueAt: null },
    ]);
    checklistGroupModel.bulkAssignGroupItemsToUsers.mockResolvedValue(['item-1', 'item-2']);
    checklistModel.findChecklistItems.mockResolvedValue([{ id: 'item-1' }, { id: 'item-2' }]);

    const res = await checklistGroupService.bulkAssignGroupToUsers('group-1', pmUser.id);
    expect(res.assignedItemCount).toBe(2);
    expect(brevoConfig.sendTransactionalEmail).toHaveBeenCalledTimes(2);
  });

  // Workflow C: 2-day reminder (Not Started only)
  test('C: 2-day reminder sends to Business User ONLY for Not Started (pending) items <= 2 days away', async () => {
    const now = new Date('2026-12-01T10:00:00.000Z');
    const due36h = new Date('2026-12-02T22:00:00.000Z').toISOString(); // 36h away -> upcoming_2d

    pool.query.mockResolvedValueOnce({
      rows: [
        {
          id: 'item-1',
          checklist_id: 'checklist-1',
          description: 'Pending item',
          status: 'pending',
          assigned_to: businessUser.id,
          due_at: due36h,
          release_name: 'Release 2026.1',
          brd_id: 'brd-1',
          brd_title: 'Claims Portal Modernization',
          brd_uploaded_by: pmUser.id,
          assignee_email: businessUser.email,
          assignee_name: businessUser.displayName,
        },
        {
          id: 'item-2',
          checklist_id: 'checklist-1',
          description: 'Second pending item',
          status: 'pending',
          assigned_to: businessUser.id,
          due_at: due36h,
          release_name: 'Release 2026.1',
          brd_id: 'brd-1',
          brd_title: 'Claims Portal Modernization',
          brd_uploaded_by: pmUser.id,
          assignee_email: businessUser.email,
          assignee_name: businessUser.displayName,
        },
      ],
    });

    // Verify shouldSendReminder excludes non-pending statuses
    expect(reminderService.shouldSendReminder({ status: 'completed', assigned_to: 'u1' }).shouldRemind).toBe(false);
    expect(reminderService.shouldSendReminder({ status: 'in_progress', assigned_to: 'u1' }).shouldRemind).toBe(false);
    expect(reminderService.shouldSendReminder({ status: 'issue_raised', assigned_to: 'u1' }).shouldRemind).toBe(false);
    expect(reminderService.shouldSendReminder({ status: 'pending', assigned_to: 'u1' }).shouldRemind).toBe(true);

    const summary = await reminderService.scanAndSendThresholdReminders(now);
    expect(summary.upcomingSent).toBe(1);
    expect(summary.finalDaySent).toBe(0);
    expect(brevoConfig.sendTransactionalEmail).toHaveBeenCalledTimes(1);

    const sentPayload = brevoConfig.sendTransactionalEmail.mock.calls[0][0];
    expect(sentPayload.to[0].email).toBe(businessUser.email);
    expect(sentPayload.subject).toContain('2 pending item(s)');
    expect(sentPayload.htmlContent).toContain('Claims Portal Modernization');
  });

  // Workflow D: Final-day urgent escalation (Business User + Coordinator)
  test('D: final-day escalation reaches both Business User and Coordinator', async () => {
    const now = new Date('2026-12-01T10:00:00.000Z');
    const dueToday = new Date('2026-12-01T18:00:00.000Z').toISOString();

    pool.query.mockResolvedValueOnce({
      rows: [
        {
          id: 'item-9',
          checklist_id: 'checklist-1',
          description: 'Untouched item',
          status: 'pending',
          assigned_to: businessUser.id,
          due_at: dueToday,
          release_name: 'Release 2026.1',
          brd_id: 'brd-1',
          brd_title: 'Claims Portal Modernization',
          brd_uploaded_by: pmUser.id,
          assignee_email: businessUser.email,
          assignee_name: businessUser.displayName,
        },
      ],
    });

    const summary = await reminderService.scanAndSendThresholdReminders(now);
    expect(summary.finalDaySent).toBe(1);
    expect(brevoConfig.sendTransactionalEmail).toHaveBeenCalledTimes(2);

    const recipients = brevoConfig.sendTransactionalEmail.mock.calls.map((c) => c[0].to[0].email);
    expect(recipients).toEqual([businessUser.email, pmUser.email]);
    expect(brevoConfig.sendTransactionalEmail.mock.calls[0][0].subject).toContain('URGENT');
    expect(brevoConfig.sendTransactionalEmail.mock.calls[1][0].subject).toContain('URGENT ESCALATION');
    expect(brevoConfig.sendTransactionalEmail.mock.calls[1][0].htmlContent).toContain('Alex Tester');
  });

  // Workflows E & F (Jira success)
  test('E & F (Jira success): reporting issue notifies Coordinator and sends Jira confirmation to Reporter & Coordinator', async () => {
    checklistModel.findChecklistItemById.mockResolvedValue({
      id: 'item-1',
      checklistId: 'checklist-1',
      description: 'Verify policy upload',
      assignedTo: businessUser.id,
    });
    pool.query.mockResolvedValueOnce({
      rows: [{ id: businessUser.id, email: businessUser.email, display_name: businessUser.displayName }],
    });
    jiraService.createJiraIssue.mockResolvedValue({
      issueKey: 'UAT-42',
      issueId: '10042',
      issueUrl: 'https://jira.example.com/browse/UAT-42',
    });
    const persistedIssue = {
      id: 'issue-1',
      checklistItemId: 'item-1',
      reportedBy: businessUser.id,
      description: 'Upload button freezes on large PDF',
      severity: 'high',
      jiraIssueKey: 'UAT-42',
      jiraStatus: 'Open',
      jiraSyncStatus: 'success',
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    issueModel.createIssue.mockResolvedValue(persistedIssue);
    issueModel.findIssueById.mockResolvedValue(persistedIssue);

    const issue = await issueService.reportIssue({
      checklistItemId: 'item-1',
      reportedBy: businessUser.id,
      description: 'Upload button freezes on large PDF',
      severity: 'high',
    });

    expect(issue.jiraIssueKey).toBe('UAT-42');
    // 1 (Workflow E to Coordinator) + 2 (Workflow F to Reporter & Coordinator) = 3 emails
    expect(brevoConfig.sendTransactionalEmail).toHaveBeenCalledTimes(3);

    const subjectsAndTos = brevoConfig.sendTransactionalEmail.mock.calls.map((c) => ({
      to: c[0].to[0].email,
      subject: c[0].subject,
      html: c[0].htmlContent,
    }));

    expect(subjectsAndTos[0].to).toBe(pmUser.email);
    expect(subjectsAndTos[0].subject).toContain('UAT Issue Reported');

    expect(subjectsAndTos[1].to).toBe(businessUser.email);
    expect(subjectsAndTos[1].subject).toContain('Jira Ticket Created (UAT-42)');
    expect(subjectsAndTos[1].html).toContain('https://jira.example.com/browse/UAT-42');

    expect(subjectsAndTos[2].to).toBe(pmUser.email);
    expect(subjectsAndTos[2].subject).toContain('Jira Ticket Created (UAT-42)');
  });

  // Workflow F (Jira failure)
  test('F (Jira failure): does NOT send false Jira success email and alerts Coordinator of failure', async () => {
    checklistModel.findChecklistItemById.mockResolvedValue({
      id: 'item-1',
      checklistId: 'checklist-1',
      description: 'Verify policy upload',
      assignedTo: businessUser.id,
    });
    pool.query.mockResolvedValueOnce({
      rows: [{ id: businessUser.id, email: businessUser.email, display_name: businessUser.displayName }],
    });
    jiraService.createJiraIssue.mockRejectedValue(new Error('Jira API 503 Unavailable'));

    const failedIssue = {
      id: 'issue-2',
      checklistItemId: 'item-1',
      reportedBy: businessUser.id,
      description: 'Save button error',
      severity: 'critical',
      jiraIssueKey: null,
      jiraStatus: null,
      jiraSyncStatus: 'failed',
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    issueModel.createIssue.mockResolvedValue(failedIssue);
    issueModel.findIssueById.mockResolvedValue(failedIssue);

    const issue = await issueService.reportIssue({
      checklistItemId: 'item-1',
      reportedBy: businessUser.id,
      description: 'Save button error',
      severity: 'critical',
    });

    expect(issue.jiraSyncStatus).toBe('failed');
    // 1 (Issue Alert E) + 1 (Jira Sync Failed alert to Coordinator) = 2 emails; NEVER a Jira created email
    expect(brevoConfig.sendTransactionalEmail).toHaveBeenCalledTimes(2);
    const subjects = brevoConfig.sendTransactionalEmail.mock.calls.map((c) => c[0].subject);
    expect(subjects.some((s) => s.includes('Jira Ticket Created'))).toBe(false);
    expect(subjects.some((s) => s.includes('Jira Ticket Creation Failed'))).toBe(true);
  });

  // Workflow G: Jira Resolution -> Retesting Notification
  test('G: Jira resolution sets item to in_progress (never Passed) and emails assigned Business User for retesting', async () => {
    const existingIssue = {
      id: 'issue-1',
      checklistItemId: 'item-1',
      reportedBy: businessUser.id,
      description: 'Upload button freezes',
      jiraIssueKey: 'UAT-42',
      jiraStatus: 'Open',
      status: 'open',
    };
    issueModel.findIssueById.mockResolvedValue(existingIssue);
    jiraService.mapJiraStatusToInternal.mockReturnValue('resolved');
    issueModel.updateIssue.mockResolvedValue({
      ...existingIssue,
      jiraStatus: 'Done',
      status: 'resolved',
    });
    checklistModel.findChecklistItemById.mockResolvedValue({
      id: 'item-1',
      checklistId: 'checklist-1',
      description: 'Verify policy upload',
      assignedTo: businessUser.id,
      status: 'issue_raised',
    });
    issueModel.countOpenIssuesByChecklistItem.mockResolvedValue(0);

    await issueService.syncIssueStatusFromJira('issue-1', 'Done', 'done');

    // Must revert to in_progress, NEVER completed
    expect(checklistModel.updateChecklistItem).toHaveBeenCalledWith('item-1', { status: 'in_progress' });
    expect(checklistModel.updateChecklistItem).not.toHaveBeenCalledWith('item-1', { status: 'completed' });

    expect(brevoConfig.sendTransactionalEmail).toHaveBeenCalledTimes(1);
    const emailCall = brevoConfig.sendTransactionalEmail.mock.calls[0][0];
    expect(emailCall.to[0].email).toBe(businessUser.email);
    expect(emailCall.subject).toContain('UAT Retesting Required');
    expect(emailCall.htmlContent).toContain('UAT-42');
    expect(emailCall.htmlContent).toContain('does <strong>not</strong> automatically mark this checklist item as Passed');
  });

  // Workflow H: All Passed + Signoff Ready
  test('H: sign-off generation sends Pending Approval emails to Business Owner and Coordinator', async () => {
    checklistModel.findChecklistItems.mockResolvedValue([
      { id: 'item-1', description: 'Test A', status: 'completed' },
      { id: 'item-2', description: 'Test B', status: 'completed' },
    ]);
    // Issues check returns no rows; recipients come from the SQL router in beforeEach.

    signoffModel.createSignoff.mockResolvedValue({
      id: 'signoff-1',
      checklistId: 'checklist-1',
      status: 'ready',
      summaryText: 'Summary ready',
    });

    const signoff = await signoffService.generateSignoffSummary('checklist-1', pmUser.id);
    expect(signoff.status).toBe('ready');

    expect(brevoConfig.sendTransactionalEmail).toHaveBeenCalledTimes(2);
    const calls = brevoConfig.sendTransactionalEmail.mock.calls.map((c) => c[0]);
    expect(calls.map((c) => c.to[0].email)).toEqual([businessOwner.email, pmUser.email]);
    expect(calls[0].subject).toContain('UAT Sign-Off Pending Approval');
    expect(calls[0].htmlContent).toContain('2 of 2');
    expect(calls[0].htmlContent).toContain('does <strong>not</strong> automatically approve');
  });

  // Workflow I: Sign-off Decision
  test('I: Business Owner approval/rejection sends Sign-Off Decision email to Coordinator', async () => {
    signoffModel.findSignoffById.mockResolvedValue({
      id: 'signoff-1',
      checklistId: 'checklist-1',
      status: 'ready',
      checklist: {
        id: 'checklist-1',
        releaseName: 'Release 2026.1',
        brdId: 'brd-1',
      },
    });
    signoffModel.updateSignoff.mockResolvedValue({
      id: 'signoff-1',
      checklistId: 'checklist-1',
      status: 'rejected',
      decidedBy: businessOwner.id,
      decidedAt: '2026-12-01T15:00:00.000Z',
      rejectionReason: 'Missing screenshot evidence on item 2',
    });

    await signoffService.approveOrRejectSignoff(
      'signoff-1',
      { decision: 'rejected', rejectionReason: 'Missing screenshot evidence on item 2' },
      businessOwner.id,
      'business_owner'
    );

    expect(brevoConfig.sendTransactionalEmail).toHaveBeenCalledTimes(1);
    const emailCall = brevoConfig.sendTransactionalEmail.mock.calls[0][0];
    expect(emailCall.to[0].email).toBe(pmUser.email);
    expect(emailCall.subject).toContain('Sign-Off Rejected');
    expect(emailCall.htmlContent).toContain('Morgan Owner');
    expect(emailCall.htmlContent).toContain('Missing screenshot evidence on item 2');
  });

  // Duplicate prevention
  test('Duplicate prevention: repeated business event with same idempotencyKey sends only once', async () => {
    notificationModel.createNotification
      .mockResolvedValueOnce({ notification: { id: 'notif-1' }, created: true })
      .mockResolvedValueOnce({ notification: { id: 'notif-1' }, created: false });

    const first = await notificationService.dispatchNotificationAndEmail({
      user: businessUser,
      type: 'uat_assignment',
      relatedEntityType: 'checklist',
      relatedEntityId: 'checklist-1',
      idempotencyKey: 'assign:item-1:user-bu-1',
      data: {
        projectName: 'Claims Portal',
        checklistName: 'Release 1',
        assignedCount: 1,
      },
    });
    const second = await notificationService.dispatchNotificationAndEmail({
      user: businessUser,
      type: 'uat_assignment',
      relatedEntityType: 'checklist',
      relatedEntityId: 'checklist-1',
      idempotencyKey: 'assign:item-1:user-bu-1',
      data: {
        projectName: 'Claims Portal',
        checklistName: 'Release 1',
        assignedCount: 1,
      },
    });

    expect(first.emailResult.success).toBe(true);
    expect(second.duplicate).toBe(true);
    expect(brevoConfig.sendTransactionalEmail).toHaveBeenCalledTimes(1);
  });

  // Retry handling + non-blocking failure resilience
  test('Brevo transient failures retry, queue in Redis on exhaustion (never marked sent), and retry queue delivers later', async () => {
    // 1. Transient failure then success within retry loop
    const err503 = Object.assign(new Error('Service Unavailable'), { response: { status: 503 } });
    brevoConfig.sendTransactionalEmail
      .mockRejectedValueOnce(err503)
      .mockResolvedValueOnce({ messageId: '<recovered-1>' });

    const retryOk = await emailService.sendTemplatedEmail({
      notificationId: 'notif-retry',
      type: 'uat_assignment',
      to: businessUser.email,
      toName: businessUser.displayName,
      data: { projectName: 'Claims', checklistName: 'R1', assignedCount: 1 },
    });

    expect(retryOk.success).toBe(true);
    expect(brevoConfig.sendTransactionalEmail).toHaveBeenCalledTimes(2);
    expect(notificationModel.updateNotificationDelivery).toHaveBeenCalledWith(
      'notif-retry',
      expect.objectContaining({ deliveryStatus: 'sent', brevoMessageId: '<recovered-1>' })
    );

    // 2. Exhausted retries -> queued in Redis, status='queued' (NOT 'sent')
    brevoConfig.sendTransactionalEmail.mockRejectedValue(err503);
    const exhausted = await emailService.sendTemplatedEmail({
      notificationId: 'notif-fail',
      type: 'uat_assignment',
      to: businessUser.email,
      toName: businessUser.displayName,
      data: { projectName: 'Claims', checklistName: 'R1', assignedCount: 1 },
    });

    expect(exhausted.success).toBe(false);
    expect(exhausted.status).toBe('queued');
    expect(redisList).toHaveLength(1);
    expect(notificationModel.updateNotificationDelivery).toHaveBeenCalledWith(
      'notif-fail',
      expect.objectContaining({ deliveryStatus: 'queued' })
    );

    // 3. Background retry queue succeeds when Brevo recovers
    brevoConfig.sendTransactionalEmail.mockResolvedValueOnce({ messageId: '<from-queue-1>' });
    const queueResult = await emailService.processEmailRetryQueue();
    expect(queueResult).toEqual({ processed: 1, sent: 1, failed: 0 });
    expect(notificationModel.updateNotificationDelivery).toHaveBeenCalledWith(
      'notif-fail',
      expect.objectContaining({ deliveryStatus: 'sent', brevoMessageId: '<from-queue-1>' })
    );
  });

  test('Brevo outage does NOT roll back or fail checklist assignment', async () => {
    brevoConfig.sendTransactionalEmail.mockRejectedValue(new Error('Brevo down'));
    checklistModel.findChecklistItemById.mockResolvedValue({
      id: 'item-1',
      checklistId: 'checklist-1',
      description: 'Test item',
      assignedTo: null,
    });
    checklistModel.updateChecklistItem.mockResolvedValue({
      id: 'item-1',
      checklistId: 'checklist-1',
      description: 'Test item',
      assignedTo: businessUser.id,
    });
    checklistModel.findChecklistItems.mockResolvedValue([{ id: 'item-1' }]);

    await expect(
      checklistService.assignChecklistItem('item-1', businessUser.id, pmUser.id)
    ).resolves.toMatchObject({ id: 'item-1', assignedTo: businessUser.id });
  });
});
