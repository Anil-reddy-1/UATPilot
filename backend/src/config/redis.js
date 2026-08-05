/**
 * Redis Configuration (Legacy)
 * 
 * DEPRECATED: Use src/services/redisService.js instead
 * This file is kept for backwards compatibility only.
 * 
 * The new redisService provides:
 * - Typed helper functions for all Redis use-cases
 * - Automatic retry/reconnection logic
 * - Graceful degradation when Redis is unavailable
 * - Proper error handling and logging
 */

const redisService = require('../services/redisService');

// Re-export the new service for backwards compatibility
module.exports = {
  connectRedis: redisService.initializeRedis,
  disconnectRedis: redisService.disconnectRedis,
  redisClient: null, // Deprecated: use redisService functions instead
};
