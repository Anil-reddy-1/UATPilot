/**
 * Migration 024: screenshot evidence for checklist items
 *
 * evidence_path holds the stored filename of a screenshot a tester uploaded
 * as proof for a test. The older evidence_url column (a free-text link) is
 * kept so links already recorded keep working.
 */

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  pgm.addColumn('checklist_items', {
    evidence_path: { type: 'text' }, // nullable
  });
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.dropColumn('checklist_items', 'evidence_path');
};
