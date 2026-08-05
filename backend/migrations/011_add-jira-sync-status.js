/**
 * Migration 011: Add jira_sync_status column to issues table
 *
 * Tracks the synchronization state between our local issue record and Jira.
 * This ensures we don't lose business user reports even if Jira is down.
 *
 * States:
 *   - success: Successfully created in Jira
 *   - failed: Jira API call failed, needs retry
 *   - pending: Not yet attempted (for manual/deferred sync)
 *   - null: No Jira sync attempted or needed (default)
 */

/** @type {import('node-pg-migrate').ColumnDefinitions | undefined} */
exports.shorthands = undefined;

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  // Create enum type for jira_sync_status
  pgm.createType('jira_sync_status', ['success', 'failed', 'pending']);

  // Add column to issues table
  pgm.addColumn('issues', {
    jira_sync_status: {
      type: 'jira_sync_status',
      notNull: false, // nullable - null means no sync attempted
    },
  });

  // Add index for filtering failed syncs (for retry jobs)
  pgm.createIndex('issues', 'jira_sync_status', {
    where: "jira_sync_status = 'failed'",
  });
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.dropIndex('issues', 'jira_sync_status');
  pgm.dropColumn('issues', 'jira_sync_status');
  pgm.dropType('jira_sync_status');
};
