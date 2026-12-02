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
const crypto = require('crypto');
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

// ── Screenshot evidence for checklist items (local disk) ──

const EVIDENCE_DIR = path.join(__dirname, '../../uploads/evidence');

const IMAGE_SIGNATURES = [
  { ext: '.png', type: 'image/png', test: (b) => b.length > 8 && b.readUInt32BE(0) === 0x89504e47 },
  { ext: '.jpg', type: 'image/jpeg', test: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: '.gif', type: 'image/gif', test: (b) => b.length > 6 && b.toString('ascii', 0, 4) === 'GIF8' },
  { ext: '.webp', type: 'image/webp', test: (b) => b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' },
];

/** Image type read from the file's first bytes, or null if it isn't a supported image. */
async function detectImageType(filePath) {
  const handle = await fsp.open(filePath, 'r');
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(16), 0, 16, 0);
    const head = buffer.subarray(0, bytesRead);
    return IMAGE_SIGNATURES.find((s) => s.test(head)) || null;
  } finally {
    await handle.close();
  }
}

/** Move an uploaded temp image into evidence storage. Returns the stored filename. */
async function saveEvidenceFile(tempPath, ext) {
  await fsp.mkdir(EVIDENCE_DIR, { recursive: true });
  const name = `${crypto.randomUUID()}${ext}`;
  await fsp.rename(tempPath, path.join(EVIDENCE_DIR, name));
  return name;
}

/** Absolute path of a stored evidence file; refuses anything that isn't a bare filename. */
function evidenceFilePath(name) {
  if (!name || path.basename(name) !== name) return null;
  return path.join(EVIDENCE_DIR, name);
}

async function deleteEvidenceFile(name) {
  const full = evidenceFilePath(name);
  if (!full) return;
  await fsp.unlink(full).catch((error) => {
    if (error.code !== 'ENOENT') logger.warn('Failed to delete evidence file', { name, error: error.message });
  });
}

function evidenceContentType(name) {
  const ext = path.extname(name || '').toLowerCase();
  return { '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' }[ext] || 'application/octet-stream';
}

module.exports = {
  saveBrdFile,
  deleteBrdFile,
  isCloudinaryConfigured,
  detectImageType,
  saveEvidenceFile,
  evidenceFilePath,
  deleteEvidenceFile,
  evidenceContentType,
};
