/**
 * BRD Request Validation Middleware
 * Uses Joi for schema validation
 */

const Joi = require('joi');
const validate = require('./validate');
// Triggering docker watch

/**
 * Validation schema for BRD upload
 */
const uploadBrdSchema = Joi.object({
  title: Joi.string().trim().min(1).max(255).required().messages({
    'string.empty': 'Title is required',
    'string.max': 'Title must not exceed 255 characters',
    'any.required': 'Title is required',
  }),
  release_name: Joi.string().trim().min(1).max(255).required().messages({
    'string.empty': 'Release name is required',
    'string.max': 'Release name must not exceed 255 characters',
    'any.required': 'Release name is required',
  }),
  project_id: Joi.string().uuid().required().messages({
    'any.required': 'Project is required',
    'string.guid': 'Project must be a valid id',
  }),
});

/**
 * Validation schema for BRD query parameters
 */
const queryBrdsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  status: Joi.string().valid('uploaded', 'processing', 'processed', 'failed'),
  release_name: Joi.string().trim(),
  project_id: Joi.string().uuid(),
});

/**
 * Middleware to validate BRD upload request body
 */
const validateUploadBrd = validate(uploadBrdSchema, 'body');

/**
 * Middleware to validate BRD query parameters
 */
const validateQueryBrds = validate(queryBrdsSchema, 'query');

module.exports = {
  validateUploadBrd,
  validateQueryBrds,
};
