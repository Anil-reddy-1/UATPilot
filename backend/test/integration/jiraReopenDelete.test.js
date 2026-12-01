const { mockAuth } = require('../helpers/auth');
mockAuth();

const issueService = require('../../src/services/issueService');
const { pool, resetDb, closeDb } = require('../helpers/db');
const { createUser, createProject, createBrdChain, createIssue, createSignoff } = require('../helpers/fixtures');

let pm, bu, project, chain;
const issueRow = async (id) => (await pool.query('SELECT * FROM issues WHERE id = $1', [id])).rows[0];
const itemStatus = async (id) => (await pool.query('SELECT status FROM checklist_items WHERE id = $1', [id])).rows[0].status;
const audits = async (action, id) =>
  (await pool.query('SELECT * FROM audit_logs WHERE action = $1 AND entity_id = $2', [action, id])).rows;

beforeEach(async () => {
  await resetDb();
  pm = await createUser('pm_ba');
  bu = await createUser('business_user');
  project = await createProject({ pm, members: [bu] });
  chain = await createBrdChain({ project, assignee: bu, itemCount: 1 });
});

afterAll(closeDb);

describe('reopened in Jira', () => {
  test('resolved → reopened: issue open, item issue_raised, ready sign-off withdrawn', async () => {
    await pool.query(`UPDATE checklist_items SET status = 'completed', completed_at = now() WHERE id = $1`, [chain.items[0].id]);
    const issue = await createIssue({ item: chain.items[0], reporter: bu, status: 'resolved', jiraIssueKey: 'UAT-1' });
    const s = await createSignoff({ checklist: chain.checklist, status: 'ready' });

    await issueService.syncIssueStatusFromJira(issue.id, 'Reopened', 'new');

    expect((await issueRow(issue.id)).status).toBe('open');
    expect(await itemStatus(chain.items[0].id)).toBe('issue_raised');
    const signoff = (await pool.query('SELECT status, cancelled_reason FROM signoffs WHERE id = $1', [s.id])).rows[0];
    expect(signoff).toMatchObject({ status: 'draft', cancelled_reason: 'Jira issue UAT-1 was reopened' });
    expect(await audits('issue.reopened', issue.id)).toHaveLength(1);
  });

  test('reopen on an approved checklist: issue open, item and sign-off untouched (Review Focus #3)', async () => {
    await pool.query(`UPDATE checklist_items SET status = 'completed', completed_at = now() WHERE id = $1`, [chain.items[0].id]);
    await pool.query(`UPDATE checklists SET status = 'archived' WHERE id = $1`, [chain.checklist.id]);
    const issue = await createIssue({ item: chain.items[0], reporter: bu, status: 'closed', jiraIssueKey: 'UAT-2' });
    const s = await createSignoff({ checklist: chain.checklist, status: 'approved' });

    await issueService.syncIssueStatusFromJira(issue.id, 'In Progress', 'indeterminate');

    expect((await issueRow(issue.id)).status).toBe('assigned');
    expect(await itemStatus(chain.items[0].id)).toBe('completed');
    expect((await pool.query('SELECT status FROM signoffs WHERE id = $1', [s.id])).rows[0].status).toBe('approved');
    expect(await audits('issue.reopened_after_signoff', issue.id)).toHaveLength(1);
  });

  test('open → in progress is just a status update', async () => {
    await pool.query(`UPDATE checklist_items SET status = 'issue_raised' WHERE id = $1`, [chain.items[0].id]);
    const issue = await createIssue({ item: chain.items[0], reporter: bu, status: 'open', jiraIssueKey: 'UAT-3' });
    await issueService.syncIssueStatusFromJira(issue.id, 'In Progress', 'indeterminate');
    expect((await issueRow(issue.id)).status).toBe('assigned');
    expect(await itemStatus(chain.items[0].id)).toBe('issue_raised');
    expect(await audits('issue.reopened', issue.id)).toHaveLength(0);
  });
});

describe('deleted in Jira', () => {
  test('stays open, marked deleted, PM notified once even if called twice', async () => {
    const issue = await createIssue({ item: chain.items[0], reporter: bu, status: 'open', jiraIssueKey: 'UAT-4' });
    await issueService.markIssueDeletedInJira(issue.id);
    await issueService.markIssueDeletedInJira(issue.id);

    const row = await issueRow(issue.id);
    expect(row).toMatchObject({ status: 'open', jira_sync_status: 'deleted', jira_issue_key: 'UAT-4' });
    const notes = await pool.query(`SELECT * FROM notifications WHERE user_id = $1 AND type = 'jira_issue_deleted'`, [pm.id]);
    expect(notes.rows).toHaveLength(1);
    expect(await audits('issue.jira_deleted', issue.id)).toHaveLength(1);
  });
});
