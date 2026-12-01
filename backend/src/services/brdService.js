/**
 * BRD Business Logic Service
 * Handles BRD file uploads, text extraction, and retrieval
 */

const path = require("path");
const fs = require("fs").promises;
const brdModel = require("../models/brdModel");
const auditLogModel = require("../models/auditLogModel");
const fileExtractionService = require("./fileExtractionService");
const {
  NotFoundError,
  BadRequestError,
  UnprocessableEntityError,
} = require("../utils/error");
const logger = require("../utils/logger");
const access = require("./projectAccess");

/**
 * Upload directory for BRD files
 * Stored in backend/uploads/brds/
 */
const UPLOAD_DIR = path.join(__dirname, "../../uploads/brds");

/**
 * Ensure upload directory exists
 */
async function ensureUploadDir() {
  try {
    await fs.access(UPLOAD_DIR);
  } catch {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    logger.info("Created BRD upload directory", { path: UPLOAD_DIR });
  }
}

/**
 * Upload and process a new BRD
 * @param {Object} fileData - Multer file object
 * @param {string} title - BRD title
 * @param {string} releaseName - Release name
 * @param {string} uploadedBy - User ID (UUID)
 * @returns {Promise<Object>} Created BRD record
 */
async function uploadBrd({ file, title, releaseName, uploadedBy, projectId, user }) {
  if (!projectId) {
    throw new BadRequestError("Project is required");
  }
  try {
    await access.assertCanManageProject(user, projectId);
  } catch (err) {
    if (file && file.path) await fs.unlink(file.path).catch(() => {});
    throw err;
  }

  // Validate required fields
  if (!file) {
    throw new BadRequestError("File is required");
  }
  if (!title || !title.trim()) {
    throw new BadRequestError("Title is required");
  }
  if (!releaseName || !releaseName.trim()) {
    throw new BadRequestError("Release name is required");
  }
  if (!uploadedBy) {
    throw new BadRequestError("Uploaded by user ID is required");
  }

  // Validate file type
  const validation = fileExtractionService.validateFile(
    file.originalname,
    file.mimetype,
  );
  if (!validation.valid) {
    throw new BadRequestError(validation.error);
  }

  // Validate file size
  if (file.size > fileExtractionService.MAX_FILE_SIZE) {
    throw new BadRequestError(
      `File size exceeds maximum allowed size of 10MB. Got: ${(file.size / 1024 / 1024).toFixed(2)}MB`,
    );
  }

  await ensureUploadDir();

  // Generate unique filename: timestamp_uuid_originalname
  const timestamp = Date.now();
  const ext = path.extname(file.originalname);
  const baseName = path.basename(file.originalname, ext);
  const sanitizedBaseName = baseName.replace(/[^a-zA-Z0-9_-]/g, "_");
  const uniqueFilename = `${timestamp}_${sanitizedBaseName}${ext}`;
  const storagePath = path.join(UPLOAD_DIR, uniqueFilename);

  try {
    // Ensure uploaded temp file exists before moving
    try {
      await fs.access(file.path);
    } catch (err) {
      logger.error("Uploaded temp file missing", {
        tempPath: file.path,
        error: err.message,
      });
      throw new BadRequestError(
        "Uploaded file not found on server temporary storage",
      );
    }

    // Move uploaded file to permanent location
    await fs.rename(file.path, storagePath);
    logger.info("File saved to storage", {
      originalname: file.originalname,
      storagePath,
    });

    // Extract text from file
    let rawText;
    let status = "uploaded";
    let extractionError = null;

    try {
      rawText = await fileExtractionService.extractText(
        storagePath,
        file.originalname,
      );
      status = "uploaded"; // Extraction successful
      logger.info("Text extraction successful", {
        filename: file.originalname,
        textLength: rawText.length,
      });
    } catch (error) {
      // Extraction failed - mark as failed and store error details
      status = "failed";
      extractionError = error.message;
      rawText = null;
      logger.error("Text extraction failed", {
        filename: file.originalname,
        error: error.message,
      });
    }

    // Create BRD record in database
    const brd = await brdModel.createBrd({
      title: title.trim(),
      originalFilename: file.originalname,
      storagePath,
      rawText,
      uploadedBy,
      releaseName: releaseName.trim(),
      status,
      projectId,
    });

    // Audit log entry for BRD upload (FR-011: document trails)
    await auditLogModel.createAuditLog({
      actorId: uploadedBy,
      action: "brd.uploaded",
      entityType: "brd",
      entityId: brd.id,
      metadata: {
        title: brd.title,
        releaseName: brd.releaseName,
        originalFilename: file.originalname,
        fileSize: file.size,
        status: brd.status,
        extractionSuccess: status === "uploaded",
        extractionError: extractionError || null,
      },
    });

    // If extraction failed, throw error with BRD ID for reference
    if (status === "failed") {
      throw new UnprocessableEntityError(
        `BRD uploaded but text extraction failed: ${extractionError}. BRD ID: ${brd.id}`,
        "EXTRACTION_FAILED",
      );
    }

    return brd;
  } catch (error) {
    // Clean up file if database operation fails
    try {
      await fs.unlink(storagePath);
      logger.warn("Cleaned up file after error", { storagePath });
    } catch (unlinkError) {
      logger.error("Failed to clean up file after error", {
        storagePath,
        error: unlinkError.message,
      });
    }
    throw error;
  }
}

/**
 * Get paginated list of BRDs with filters
 */
async function getBrds({
  page = 1,
  limit = 10,
  status,
  releaseName,
  uploadedBy,
  projectId,
  user,
}) {
  const parsedPage = Math.max(1, parseInt(page, 10) || 1);
  const parsedLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

  const { brds, total } = await brdModel.findAllBrds({
    page: parsedPage,
    limit: parsedLimit,
    status,
    releaseName,
    uploadedBy,
    projectId,
    scope: (i) => access.scopeSql(user, 'brds', i),
  });

  return {
    brds,
    page: parsedPage,
    limit: parsedLimit,
    total,
  };
}

/**
 * Get single BRD by ID
 */
async function getBrdById(id, user) {
  if (!id) {
    throw new BadRequestError("BRD ID is required");
  }
  if (user) {
    await access.assertAccessVia("projectIdForBrd", id, user);
  }

  const brd = await brdModel.findBrdById(id);
  if (!brd) {
    throw new NotFoundError(`BRD with ID '${id}' not found`, "BRD");
  }

  return brd;
}

/**
 * Update BRD status (used by checklist generation process)
 */
async function updateBrdStatus(id, status) {
  const brd = await getBrdById(id);
  return brdModel.updateBrd(id, { status });
}

/**
 * Delete BRD and associated file
 * @param {string} id - BRD UUID
 * @param {string} actorId - User ID performing deletion (for audit)
 */
async function deleteBrd(id, user) {
  await access.assertAccessVia("projectIdForBrd", id, user, { manage: true });
  const actorId = user.id;
  const brd = await getBrdById(id);

  // Delete file from storage
  try {
    await fs.unlink(brd.storagePath);
    logger.info("Deleted BRD file from storage", {
      storagePath: brd.storagePath,
    });
  } catch (error) {
    logger.warn("Failed to delete BRD file from storage", {
      storagePath: brd.storagePath,
      error: error.message,
    });
  }

  // Delete database record
  await brdModel.deleteBrd(id);

  // Audit log entry for BRD deletion (FR-011: document trails)
  await auditLogModel.createAuditLog({
    actorId: actorId || null,
    action: "brd.deleted",
    entityType: "brd",
    entityId: id,
    metadata: {
      title: brd.title,
      releaseName: brd.releaseName,
      originalFilename: brd.originalFilename,
      uploadedBy: brd.uploadedBy,
    },
  });

  return brd;
}

module.exports = {
  uploadBrd,
  getBrds,
  getBrdById,
  updateBrdStatus,
  deleteBrd,
};
