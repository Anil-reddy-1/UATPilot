/**
 * Migration 015: Add description column to checklists
 */

exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.addColumn("checklists", {
    description: { type: "text", notNull: false },
  });
};

exports.down = (pgm) => {
  pgm.dropColumn("checklists", "description");
};
