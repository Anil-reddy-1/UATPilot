/**
 * Multer Upload Middleware Configuration
 * Handles multipart/form-data file uploads
 */

const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { BadRequestError } = require("../utils/error");

/**
 * Temporary upload directory (multer temp storage before processing)
 */
const TEMP_UPLOAD_DIR = path.join(__dirname, "../../uploads/temp");

// Ensure temporary upload directory exists at startup
try {
  if (!fs.existsSync(TEMP_UPLOAD_DIR)) {
    fs.mkdirSync(TEMP_UPLOAD_DIR, { recursive: true });
  }
} catch (err) {
  // If directory creation fails, throw so app startup surfaces error
  // This is a critical failure for file uploads
  // eslint-disable-next-line no-console
  console.error("Failed to create TEMP_UPLOAD_DIR", TEMP_UPLOAD_DIR, err);
  throw err;
}

/**
 * Maximum file size: 10MB
 */
const MAX_FILE_SIZE = 10 * 1024 * 1024;

/**
 * Allowed file extensions
 */
const ALLOWED_EXTENSIONS = [".pdf", ".docx", ".txt", ".md"];

/**
 * Multer storage configuration
 * Uses disk storage in temp directory, files are moved to permanent location in service layer
 */
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, TEMP_UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    // Generate unique temporary filename
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    cb(null, `temp-${uniqueSuffix}${ext}`);
  },
});

/**
 * File filter: validate extension
 */
const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();

  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    const error = new BadRequestError(
      `Invalid file type. Allowed types: PDF (.pdf), Word (.docx), Text (.txt), Markdown (.md). Got: ${ext || "unknown"}`,
    );
    return cb(error, false);
  }

  cb(null, true);
};

/**
 * Multer instance for BRD uploads
 */
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1, // Only one file per request
  },
});

/**
 * Screenshot evidence for checklist items: images only, up to 5MB.
 * The file's real type is checked again from its bytes in the service layer.
 */
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp", ".gif"];

const imageUpload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!IMAGE_EXTENSIONS.includes(ext)) {
      return cb(
        new BadRequestError(
          `Screenshots must be PNG, JPG, WebP or GIF images. Got: ${ext || "unknown"}`,
        ),
        false,
      );
    }
    req.uploadLimitMb = MAX_IMAGE_SIZE / (1024 * 1024);
    cb(null, true);
  },
  limits: { fileSize: MAX_IMAGE_SIZE, files: 1 },
});

/**
 * Error handler for multer errors
 */
function handleMulterError(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return next(
        new BadRequestError(
          `File size exceeds maximum allowed size of ${req.uploadLimitMb || 10}MB`,
        ),
      );
    }
    if (err.code === "LIMIT_FILE_COUNT") {
      return next(
        new BadRequestError("Only one file can be uploaded at a time"),
      );
    }
    if (err.code === "LIMIT_UNEXPECTED_FILE") {
      return next(
        new BadRequestError(
          'Unexpected field name. Use "file" as the field name',
        ),
      );
    }
    return next(new BadRequestError(`File upload error: ${err.message}`));
  }
  next(err);
}

module.exports = {
  upload,
  imageUpload,
  handleMulterError,
};
