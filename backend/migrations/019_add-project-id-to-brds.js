/**
 * Migration 019: brds.project_id + backfill
 *
 * Backfill: one "Unassigned — <uploader>" project per distinct BRD uploader,
 * PM = uploader, so every PM keeps seeing exactly the BRDs they uploaded.
 * Members: testers assigned to an item or in a group under those BRDs, plus
 * every business_owner (they currently see everything).
 */

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.addColumns('brds', {
    project_id: { type: 'uuid', references: 'projects(id)', onDelete: 'RESTRICT' },
  });

  pgm.sql(`
    WITH uploaders AS (
      SELECT DISTINCT u.id, u.email, u.created_at, COALESCE(NULLIF(u.display_name, ''), u.email) AS label
      FROM brds b JOIN users u ON u.id = b.uploaded_by
    ),
    labelled AS (
      SELECT id, email, label,
             ROW_NUMBER() OVER (PARTITION BY lower(label) ORDER BY created_at, id) AS rn
      FROM uploaders
    )
    INSERT INTO projects (name, pm_id, created_by)
    SELECT 'Unassigned — ' || label || CASE WHEN rn > 1 THEN ' (' || email || ')' ELSE '' END, id, id
    FROM labelled;
  `);

  pgm.sql(`
    UPDATE brds b SET project_id = p.id
    FROM projects p
    WHERE p.pm_id = b.uploaded_by AND p.name LIKE 'Unassigned — %';
  `);

  pgm.sql(`
    INSERT INTO project_members (project_id, user_id)
    SELECT DISTINCT b.project_id, ci.assigned_to
    FROM checklist_items ci
    JOIN checklists c ON c.id = ci.checklist_id
    JOIN brds b ON b.id = c.brd_id
    JOIN users u ON u.id = ci.assigned_to AND u.role IN ('business_user', 'business_owner')
    UNION
    SELECT DISTINCT b.project_id, gu.user_id
    FROM checklist_group_users gu
    JOIN checklist_groups g ON g.id = gu.group_id
    JOIN checklists c ON c.id = g.checklist_id
    JOIN brds b ON b.id = c.brd_id
    JOIN users u ON u.id = gu.user_id AND u.role IN ('business_user', 'business_owner')
    UNION
    SELECT p.id, u.id FROM projects p CROSS JOIN users u WHERE u.role = 'business_owner'
    ON CONFLICT DO NOTHING;
  `);

  pgm.alterColumn('brds', 'project_id', { notNull: true });
  pgm.createIndex('brds', 'project_id');
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.dropColumns('brds', ['project_id']);
  pgm.sql(`DELETE FROM projects WHERE name LIKE 'Unassigned — %';`);
};
