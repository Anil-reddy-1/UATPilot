/**
 * File Storage Service — where BRD files live.
 *
 * Cloudinary (private "authenticated" raw assets under uatpilot/brds) when
 * CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET are set;
 * otherwise local disk under backend/uploads/brds.
 *
 * storage_path values: "cloudinary:<public_id>" or an absolute local path.
 */

const path = require('path');
const fsp = require('fs/promises');
const cloudinary = require('cloudinary');
const logger = require('../utils/logger');

const CLOUDINARY_PREFIX = 'cloudinary:';
const CLOUDINARY_FOLDER = 'uatpilot/brds';
const LOCAL_DIR = path.join(__dirname, '../../uploads/brds');

const cloudConfig = {
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
};

function isCloudinaryConfigured() {
  return Boolean(cloudConfig.cloud_name && cloudConfig.api_key && cloudConfig.api_secret);
}

if (isCloudinaryConfigured()) {
  cloudinary.v2.config({ ...cloudConfig, secure: true });
}

function localFilename(originalName) {
  const ext = path.extname(originalName);
  const base = path.basename(originalName, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${Date.now()}_${base}${ext}`;
}

/**
 * Persist an uploaded temp file. The temp file is consumed (moved or deleted).
 * @returns {Promise<{ storagePath: string }>}
 */
async function saveBrdFile(tempPath, originalName) {
  if (isCloudinaryConfigured()) {
    const result = await cloudinary.v2.uploader.upload(tempPath, {
      resource_type: 'raw',
      type: 'authenticated',
      folder: CLOUDINARY_FOLDER,
      use_filename: true,
      unique_filename: true,
      filename_override: originalName,
    });
    await fsp.unlink(tempPath).catch(() => {});
    logger.info('BRD file stored in Cloudinary', { publicId: result.public_id });
    return { storagePath: `${CLOUDINARY_PREFIX}${result.public_id}` };
  }

  await fsp.mkdir(LOCAL_DIR, { recursive: true });
  const storagePath = path.join(LOCAL_DIR, localFilename(originalName));
  await fsp.rename(tempPath, storagePath);
  logger.info('BRD file stored locally', { storagePath });
  return { storagePath };
}

/**
 * Remove a stored BRD file. Never throws — a missing file must not block
 * deleting the BRD record.
 */
async function deleteBrdFile(storagePath) {
  if (!storagePath) return;
  try {
    if (storagePath.startsWith(CLOUDINARY_PREFIX)) {
      await cloudinary.v2.uploader.destroy(storagePath.slice(CLOUDINARY_PREFIX.length), {
        resource_type: 'raw',
        type: 'authenticated',
      });
    } else {
      await fsp.unlink(storagePath);
    }
  } catch (error) {
    logger.warn('Failed to delete stored BRD file', { storagePath, error: error.message });
  }
}

module.exports = { saveBrdFile, deleteBrdFile, isCloudinaryConfigured };
