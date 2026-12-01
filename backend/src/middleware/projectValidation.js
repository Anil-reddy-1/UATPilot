/**
 * Project request validation (Joi)
 */
const Joi = require('joi');
const validate = require('./validate');

const createProjectSchema = Joi.object({
  name: Joi.string().trim().min(1).max(120).required(),
  client_name: Joi.string().trim().max(120).allow('', null),
  description: Joi.string().trim().max(2000).allow('', null),
});

const updateProjectSchema = Joi.object({
  name: Joi.string().trim().min(1).max(120),
  client_name: Joi.string().trim().max(120).allow('', null),
  description: Joi.string().trim().max(2000).allow('', null),
  pm_id: Joi.string().uuid(),
}).min(1);

const addMembersSchema = Joi.object({
  userIds: Joi.array().items(Joi.string().uuid()).min(1).max(200).required(),
});

const moveBrdSchema = Joi.object({
  project_id: Joi.string().uuid().required(),
});

module.exports = {
  validateCreateProject: validate(createProjectSchema),
  validateUpdateProject: validate(updateProjectSchema),
  validateAddMembers: validate(addMembersSchema),
  validateMoveBrd: validate(moveBrdSchema),
};
