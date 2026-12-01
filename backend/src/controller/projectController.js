/**
 * Project Controller
 */
const projectService = require('../services/projectService');
const response = require('../utils/response');

const toFields = (body) => ({
  name: body.name,
  clientName: body.client_name === '' ? null : body.client_name,
  description: body.description === '' ? null : body.description,
  pmId: body.pm_id,
});

const handle = (fn) => async (req, res, next) => {
  try {
    return await fn(req, res);
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  createProject: handle(async (req, res) =>
    response.created(res, { data: await projectService.createProject(toFields(req.body), req.user) })
  ),
  listProjects: handle(async (req, res) =>
    response.success(res, { data: await projectService.listProjects(req.user) })
  ),
  getProject: handle(async (req, res) =>
    response.success(res, { data: await projectService.getProject(req.params.id, req.user) })
  ),
  updateProject: handle(async (req, res) =>
    response.success(res, { data: await projectService.updateProject(req.params.id, toFields(req.body), req.user) })
  ),
  listMembers: handle(async (req, res) =>
    response.success(res, { data: await projectService.listMembers(req.params.id, req.user) })
  ),
  addMembers: handle(async (req, res) =>
    response.created(res, { data: await projectService.addMembers(req.params.id, req.body.userIds, req.user) })
  ),
  removeMember: handle(async (req, res) =>
    response.success(res, { data: await projectService.removeMember(req.params.id, req.params.userId, req.user) })
  ),
  moveBrd: handle(async (req, res) =>
    response.success(res, { data: await projectService.moveBrd(req.params.id, req.body.project_id, req.user) })
  ),
};
