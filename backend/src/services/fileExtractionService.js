/**
 * File Extraction Service
 * Extracts raw text from uploaded BRD files (PDF, DOCX, TXT, MD)
 */

const fs = require('fs').promises;
const path = require('path');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const logger = require('../utils/logger');

/**
 * Supported file extensions and their MIME types
 */
const ALLOWED_EXTENSIONS = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
};

const ALLOWED_MIME_TYPES = Object.values(ALLOWED_EXTENSIONS);

/**
 * Maximum file size: 10MB
 */
const MAX_FILE_SIZE = 10 * 1024 * 1024;

/**
 * Validate file extension and MIME type
 * @param {string} filename - Original filename
 * @param {string} mimetype - File MIME type from multer
 * @returns {{valid: boolean, error?: string}}
 */
function validateFile(filename, mimetype) {
  const ext = path.extname(filename).toLowerCase();

  if (!ALLOWED_EXTENSIONS[ext]) {
    return {
      valid: false,
      error: `Invalid file type. Allowed types: PDF (.pdf), Word (.docx), Text (.txt), Markdown (.md). Got: ${ext || 'unknown'}`,
    };
  }

  // MIME type check (some browsers/systems may report different MIME types)
  const expectedMime = ALLOWED_EXTENSIONS[ext];
  const validMimes = [expectedMime, 'application/octet-stream']; // Allow generic binary for .md

  if (ext === '.txt' || ext === '.md') {
    validMimes.push('text/plain', 'text/markdown', 'text/x-markdown');
  }

  if (!validMimes.includes(mimetype)) {
    logger.warn('MIME type mismatch', { filename, expected: expectedMime, got: mimetype });
    // Don't fail on MIME mismatch - rely on extension instead
  }

  return { valid: true };
}

/**
 * Extract text from a PDF file
 * @param {string} filePath - Path to PDF file
 * @returns {Promise<string>} Extracted text
 */
async function extractPdf(filePath) {
  try {
    const dataBuffer = await fs.readFile(filePath);
    const data = await pdfParse(dataBuffer);
    const text = data.text.trim();

    if (!text || text.length === 0) {
      throw new Error('PDF appears to be empty or contains no extractable text');
    }

    logger.info('PDF extraction successful', {
      file: path.basename(filePath),
      pages: data.numpages,
      textLength: text.length,
    });

    return text;
  } catch (error) {
    logger.error('PDF extraction failed', {
      file: path.basename(filePath),
      error: error.message,
    });
    throw new Error(`Failed to extract text from PDF: ${error.message}`);
  }
}

/**
 * Extract text from a DOCX file
 * @param {string} filePath - Path to DOCX file
 * @returns {Promise<string>} Extracted text
 */
async function extractDocx(filePath) {
  try {
    const result = await mammoth.extractRawText({ path: filePath });
    const text = result.value.trim();

    if (!text || text.length === 0) {
      throw new Error('DOCX appears to be empty or contains no extractable text');
    }

    if (result.messages && result.messages.length > 0) {
      logger.debug('DOCX extraction warnings', {
        file: path.basename(filePath),
        messages: result.messages,
      });
    }

    logger.info('DOCX extraction successful', {
      file: path.basename(filePath),
      textLength: text.length,
    });

    return text;
  } catch (error) {
    logger.error('DOCX extraction failed', {
      file: path.basename(filePath),
      error: error.message,
    });
    throw new Error(`Failed to extract text from DOCX: ${error.message}`);
  }
}

/**
 * Extract text from a plain text file (TXT or MD)
 * @param {string} filePath - Path to text file
 * @returns {Promise<string>} File contents
 */
async function extractText(filePath) {
  try {
    const text = await fs.readFile(filePath, 'utf-8');
    const trimmed = text.trim();

    if (!trimmed || trimmed.length === 0) {
      throw new Error('Text file appears to be empty');
    }

    logger.info('Text file extraction successful', {
      file: path.basename(filePath),
      textLength: trimmed.length,
    });

    return trimmed;
  } catch (error) {
    logger.error('Text file extraction failed', {
      file: path.basename(filePath),
      error: error.message,
    });
    throw new Error(`Failed to read text file: ${error.message}`);
  }
}

/**
 * Extract text from uploaded file based on extension
 * @param {string} filePath - Path to uploaded file
 * @param {string} originalFilename - Original filename with extension
 * @returns {Promise<string>} Extracted text content
 */
async function extractText(filePath, originalFilename) {
  const ext = path.extname(originalFilename).toLowerCase();

  switch (ext) {
    case '.pdf':
      return extractPdf(filePath);
    case '.docx':
      return extractDocx(filePath);
    case '.txt':
    case '.md':
      return extractTextFile(filePath);
    default:
      throw new Error(`Unsupported file type: ${ext}`);
  }
}

/**
 * Helper to read plain text files
 */
async function extractTextFile(filePath) {
  try {
    const text = await fs.readFile(filePath, 'utf-8');
    const trimmed = text.trim();

    if (!trimmed || trimmed.length === 0) {
      throw new Error('Text file appears to be empty');
    }

    logger.info('Text file extraction successful', {
      file: path.basename(filePath),
      textLength: trimmed.length,
    });

    return trimmed;
  } catch (error) {
    logger.error('Text file extraction failed', {
      file: path.basename(filePath),
      error: error.message,
    });
    throw new Error(`Failed to read text file: ${error.message}`);
  }
}

module.exports = {
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE,
  validateFile,
  extractText,
};
