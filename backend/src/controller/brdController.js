/**
 * BRD HTTP Controller Handlers
 * Receives Express requests, calls BRD service, and formats responses
 */

const brdService = require('../services/brdService');
const response = require('../utils/response');

/**
 * POST /api/v1/brds
 * Upload a new BRD file
 */
async function uploadBrd(req, res, next) {
  try {
    const { title, release_name: releaseName, project_id: projectId } = req.body;
    const file = req.file;
    const uploadedBy = req.user.id; // From authenticate middleware

    const brd = await brdService.uploadBrd({
      file,
      title,
      releaseName,
      uploadedBy,
      projectId,
      user: req.user,
    });

    return response.created(res, {
      data: brd,
      message: 'BRD uploaded and processed successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/brds
 * Get paginated list of BRDs with filters
 */
async function getBrds(req, res, next) {
  try {
    const { page, limit, status, release_name: releaseName, project_id: projectId } = req.query;

    const result = await brdService.getBrds({
      page,
      limit,
      status,
      releaseName,
      projectId,
      user: req.user,
    });

    return response.paginated(res, {
      data: result.brds,
      page: result.page,
      limit: result.limit,
      total: result.total,
      message: 'BRDs retrieved successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/brds/:id
 * Get single BRD by ID with raw_text included
 */
async function getBrd(req, res, next) {
  try {
    const { id } = req.params;
    const brd = await brdService.getBrdById(id, req.user);

    return response.success(res, {
      data: brd,
      message: 'BRD retrieved successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/v1/brds/:id
 * Delete BRD and associated file
 */
async function deleteBrd(req, res, next) {
  try {
    const { id } = req.params;
    await brdService.deleteBrd(id, req.user);

    return response.success(res, {
      data: null,
      message: 'BRD deleted successfully',
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  uploadBrd,
  getBrds,
  getBrd,
  deleteBrd,
};
