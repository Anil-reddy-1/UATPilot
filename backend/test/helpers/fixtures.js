/**
 * Direct-SQL fixtures for integration tests. Return raw snake_case rows.
 */
const { pool } = require('./db');

let seq = 0;
const next = () => `${Date.now().toString(36)}${(seq++).toString(36)}`;

async function createUser(role = 'business_user', overrides = {}) {
  const id = next();
  const { rows } = await pool.query(
    `INSERT INTO users (firebase_uid, email, display_name, role)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [
      overrides.firebase_uid || `uid-${id}`,
      overrides.email || `${role}-${id}@test.local`,
      overrides.display_name || `${role} ${id}`,
      role,
    ]
  );
  return rows[0];
}

async function createProject({ pm, members = [], name } = {}) {
  const project = (await pool.query(
    `INSERT INTO projects (name, pm_id, created_by) VALUES ($1, $2, $2) RETURNING *`,
    [name || `Project ${next()}`, pm.id]
  )).rows[0];
  for (const m of members) {
    await pool.query(
      `INSERT INTO project_members (project_id, user_id, added_by) VALUES ($1, $2, $3)`,
      [project.id, m.id, pm.id]
    );
  }
  return project;
}

async function createBrdChain({ project, uploader, itemCount = 2, assignee = null, checklistStatus = 'active', releaseName = 'R1' } = {}) {
  const brd = (await pool.query(
    `INSERT INTO brds (title, original_filename, storage_path, raw_text, uploaded_by, release_name, status, project_id)
     VALUES ($1, 'brd.txt', '/tmp/brd.txt', 'text', $2, $3, 'processed', $4) RETURNING *`,
    [`BRD ${next()}`, uploader ? uploader.id : project.pm_id, releaseName, project.id]
  )).rows[0];
  const checklist = (await pool.query(
    `INSERT INTO checklists (brd_id, release_name, generated_by_model, status)
     VALUES ($1, $2, 'test-model', $3) RETURNING *`,
    [brd.id, releaseName, checklistStatus]
  )).rows[0];
  const items = [];
  for (let i = 0; i < itemCount; i++) {
    items.push((await pool.query(
      `INSERT INTO checklist_items (checklist_id, description, assigned_to, source_ac_reference)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [checklist.id, `Item ${i + 1}`, assignee ? assignee.id : null, `AC-${i + 1}`]
    )).rows[0]);
  }
  return { brd, checklist, items };
}

async function createIssue({ item, reporter, status = 'open', jiraIssueKey = null, jiraSyncStatus = 'success', severity = 'medium' }) {
  const { rows } = await pool.query(
    `INSERT INTO issues (checklist_item_id, reported_by, description, severity, jira_issue_key, jira_status, status, jira_sync_status)
     VALUES ($1, $2, 'Broken', $3, $4, $5, $6, $7) RETURNING *`,
    [item.id, reporter.id, severity, jiraIssueKey, jiraIssueKey ? 'Open' : null, status, jiraSyncStatus]
  );
  return rows[0];
}

async function createSignoff({ checklist, status = 'ready' }) {
  const { rows } = await pool.query(
    `INSERT INTO signoffs (checklist_id, generated_by_model, summary_text, completion_stats, issue_stats, status)
     VALUES ($1, 'test-model', 'summary', '{}'::jsonb, '{}'::jsonb, $2) RETURNING *`,
    [checklist.id, status]
  );
  return rows[0];
}

module.exports = { createUser, createProject, createBrdChain, createIssue, createSignoff };
