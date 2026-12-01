/**
 * Issue Request Validation Middleware
 * Uses Joi for schema validation
 */

const Joi = require('joi');
const validate = require('./validate');

/**
 * Validation schema for reporting an issue
 */
const reportIssueSchema = Joi.object({
  description: Joi.string()
    .trim()
    .min(10)
    .max(2000)
    .required()
    .messages({
      'string.empty': 'Issue description is required',
      'string.min': 'Issue description must be at least 10 characters',
      'string.max': 'Issue description must not exceed 2000 characters',
      'any.required': 'Issue description is required',
    }),
  severity: Joi.string()
    .valid('low', 'medium', 'high', 'critical')
    .default('medium')
    .messages({
      'any.only': 'Severity must be one of: low, medium, high, critical',
    }),
});

/**
 * Validation schema for querying issues
 */
const queryIssuesSchema = Joi.object({
  status: Joi.string()
    .valid('open', 'assigned', 'resolved', 'closed')
    .optional(),
  severity: Joi.string()
    .valid('low', 'medium', 'high', 'critical')
    .optional(),
  checklist_item_id: Joi.string().uuid().optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(50),
});

/**
 * Validation schema for updating issue (for future use)
 */
const updateIssueSchema = Joi.object({
  description: Joi.string().trim().min(10).max(2000).optional(),
  severity: Joi.string()
    .valid('low', 'medium', 'high', 'critical')
    .optional(),
  status: Joi.string()
    .valid('open', 'assigned', 'resolved', 'closed')
    .optional(),
}).min(1).messages({
  'object.min': 'At least one field must be provided for update',
});

const resolveIssueSchema = Joi.object({
  status: Joi.string().valid('resolved', 'closed').required(),
  resolution_note: Joi.string().trim().min(1).max(2000).required().messages({
    'any.required': 'A resolution note is required',
    'string.empty': 'A resolution note is required',
  }),
});

module.exports = {
  validateResolveIssue: validate(resolveIssueSchema, 'body'),
  validateReportIssue: validate(reportIssueSchema, 'body'),
  validateQueryIssues: validate(queryIssuesSchema, 'query'),
  validateUpdateIssue: validate(updateIssueSchema, 'body'),
};
