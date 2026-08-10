/**
 * Checklist Request Validation Middleware
 * Uses Joi for schema validation
 */

const Joi = require("joi");
const validate = require("./validate");

/**
 * Validation schema for updating checklist (status and/or description)
 */
const updateChecklistSchema = Joi.object({
  status: Joi.string()
    .valid("draft", "active", "completed")
    .optional()
    .messages({
      "any.only": "Status must be one of: draft, active, completed",
    }),
  description: Joi.string().trim().max(2000).optional().allow(null, ""),
})
  .min(1)
  .messages({
    "object.min": "At least one field must be provided for update",
  });

/**
 * Validation schema for updating checklist item
 */
const updateChecklistItemSchema = Joi.object({
  description: Joi.string().trim().min(1).max(1000).optional(),
  sourceAcReference: Joi.string().trim().max(255).optional().allow(null, ""),
  assignedTo: Joi.string().uuid().optional().allow(null),
  status: Joi.string()
    .valid("pending", "in_progress", "completed", "blocked", "issue_raised")
    .optional(),
  comment: Joi.string().trim().max(2000).optional().allow(null, ""),
  evidenceUrl: Joi.string().uri().max(500).optional().allow(null, ""),
  dueAt: Joi.date().iso().optional().allow(null),
})
  .min(1)
  .messages({
    "object.min": "At least one field must be provided for update",
  });

/**
 * Validation schema for assigning checklist item
 */
const assignChecklistItemSchema = Joi.object({
  assigned_to: Joi.string().uuid().required().messages({
    "string.guid": "assigned_to must be a valid user UUID",
    "any.required": "assigned_to is required",
  }),
});

/**
 * Validation schema for updating checklist item status
 */
const updateChecklistItemStatusSchema = Joi.object({
  status: Joi.string()
    .valid("pending", "in_progress", "completed", "blocked", "issue_raised")
    .required()
    .messages({
      "any.only":
        "Status must be one of: pending, in_progress, completed, blocked, issue_raised",
      "any.required": "Status is required",
    }),
  comment: Joi.string().trim().max(2000).optional().allow(null, ""),
  evidence_url: Joi.string().uri().max(500).optional().allow(null, ""),
});

/**
 * Validation schema for query progress
 */
const queryProgressSchema = Joi.object({
  // No query params expected, but validate params structure
});

module.exports = {
  validateUpdateChecklist: validate(updateChecklistSchema, "body"),
  validateUpdateChecklistItem: validate(updateChecklistItemSchema, "body"),
  validateAssignChecklistItem: validate(assignChecklistItemSchema, "body"),
  validateUpdateChecklistItemStatus: validate(
    updateChecklistItemStatusSchema,
    "body",
  ),
};
