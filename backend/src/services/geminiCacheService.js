/**
 * Gemini Cache Service
 * Wrapper around Redis cache for Gemini API responses
 * 
 * Purpose: Prevent duplicate API calls for same BRD content within 1 hour
 * Tradeoff: ~50 lines of code for significant cost savings on accidental re-generation
 */

const redisService = require('./redisService');
const logger = require('../utils/logger');

/**
 * Generate checklist from BRD with caching
 * This is a wrapper pattern - actual Gemini integration will be built later
 * 
 * @param {string} brdContent - Full BRD text content
 * @param {Function} generatorFn - Async function that calls Gemini API: (brdContent) => checklist
 * @returns {Promise<Object>} Generated checklist data
 */
async function generateWithCache(brdContent, generatorFn) {
  if (!brdContent || typeof generatorFn !== 'function') {
    throw new Error('Invalid arguments: brdContent and generatorFn are required');
  }

  // Check cache first
  const cached = await redisService.getGeminiResponse(brdContent);
  if (cached) {
    logger.info('Gemini cache hit - returning cached checklist');
    return {
      ...cached,
      fromCache: true,
    };
  }

  // Cache miss - call Gemini API
  logger.info('Gemini cache miss - calling API');
  const checklist = await generatorFn(brdContent);

  // Cache the result (fire-and-forget, don't block on cache write)
  redisService.cacheGeminiResponse(brdContent, checklist).catch((err) => {
    logger.warn('Failed to cache Gemini response', { error: err.message });
  });

  return {
    ...checklist,
    fromCache: false,
  };
}

/**
 * Direct cache check without generating
 * Useful for checking if a BRD has already been processed
 * 
 * @param {string} brdContent - Full BRD text content
 * @returns {Promise<Object|null>} Cached checklist or null
 */
async function checkCache(brdContent) {
  return redisService.getGeminiResponse(brdContent);
}

/**
 * Cache Gemini response in Redis
 * 
 * @param {string} brdContent - Full BRD text content
 * @param {Object} checklist - Generated checklist data
 * @returns {Promise<void>}
 */
async function cacheGeminiResponse(brdContent, checklist) {
  return redisService.cacheGeminiResponse(brdContent, checklist);
}

module.exports = {
  generateWithCache,
  checkCache,
  cacheGeminiResponse,
};
