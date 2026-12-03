const Joi = require('joi');
const validate = require('./validate');

/**
 * Joi Validation Schemas for User Endpoints
 * Aligned with PRD schema: id, firebase_uid, email, display_name, role, created_at, updated_at
 */

const createUserSchema = Joi.object({
  firebaseUid: Joi.string().trim().required().messages({
    'any.required': 'Firebase UID is required',
  }),
  email: Joi.string().email().trim().required().messages({
    'string.email': 'Please provide a valid email address',
    'any.required': 'Email address is required',
  }),
  displayName: Joi.string().trim().min(2).max(100).optional().allow(null, ''),
  role: Joi.string().valid('business_user', 'pm_ba', 'business_owner', 'admin').default('business_user'),
});

const updateUserSchema = Joi.object({
  displayName: Joi.string().trim().min(2).max(100).optional().messages({
    'string.empty': 'Display name cannot be empty',
    'string.min': 'Display name must be at least 2 characters',
    'string.max': 'Display name must be at most 100 characters',
  }),
  role: Joi.string().valid('business_user', 'pm_ba', 'business_owner', 'admin').optional(),
}).min(1);

const updateMeSchema = Joi.object({
  displayName: Joi.string().trim().min(2).max(100).required().messages({
    'string.empty': 'Name is required',
    'string.min': 'Name must be at least 2 characters',
    'string.max': 'Name must be at most 100 characters',
    'any.required': 'Name is required',
  }),
});

const syncUserSchema = Joi.object({
  displayName: Joi.string().trim().min(2).max(100).optional().allow(null, '').messages({
    'string.min': 'Name must be at least 2 characters',
    'string.max': 'Name must be at most 100 characters',
  }),
}).default({});

const queryUserSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  role: Joi.string().valid('business_user', 'pm_ba', 'business_owner', 'admin').optional(),
  search: Joi.string().trim().allow('').optional(),
});

module.exports = {
  validateCreateUser: validate(createUserSchema, 'body'),
  validateUpdateUser: validate(updateUserSchema, 'body'),
  validateUpdateMe: validate(updateMeSchema, 'body'),
  validateSyncUser: validate(syncUserSchema, 'body'),
  validateQueryUser: validate(queryUserSchema, 'query'),
};
