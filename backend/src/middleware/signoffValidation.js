/**
 * Signoff Request Validation Middleware
 * Uses Joi for schema validation
 */

const Joi = require('joi');
const validate = require('./validate');

/**
 * Validation schema for signoff decision (BR-002 enforcement)
 * This is the CRITICAL approval gate - validation ensures data integrity
 */
const signoffDecisionSchema = Joi.object({
  decision: Joi.string()
    .valid('approved', 'rejected')
    .required()
    .messages({
      'any.only': 'Decision must be either "approved" or "rejected"',
      'any.required': 'Decision is required',
      'string.empty': 'Decision cannot be empty',
    }),
  rejection_reason: Joi.string()
    .trim()
    .min(10)
    .max(2000)
    .when('decision', {
      is: 'rejected',
      then: Joi.required(),
      otherwise: Joi.optional().allow(null, ''),
    })
    .messages({
      'string.min': 'Rejection reason must be at least 10 characters when rejecting',
      'string.max': 'Rejection reason must not exceed 2000 characters',
      'any.required': 'Rejection reason is required when decision is "rejected"',
    }),
}).messages({
  'object.unknown': 'Only "decision" and "rejection_reason" fields are allowed',
});

module.exports = {
  validateSignoffDecision: validate(signoffDecisionSchema, 'body'),
};
