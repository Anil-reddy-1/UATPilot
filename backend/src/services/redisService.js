/**
 * Redis Service Module
 * Provides typed helper functions for all Redis use-cases in the application.
 * 
 * Use-cases:
 * 1. Session/token cache: Cache verified Firebase token -> user record (id, role) for 5 minutes
 * 2. Reminder scheduling queue: ZSET for checklist item reminders, scored by due_at timestamp
 * 3. Gemini response cache: Cache BRD->checklist generation results for 1 hour
 * 
 * Design principles:
 * - Redis is NEVER the source of truth (Postgres is)
 * - Graceful degradation: if Redis is down, log warning and continue (hit Postgres directly)
 * - No raw client calls scattered across codebase - everything goes through typed helpers
 * - All operations have try-catch with fallback behavior
 */

const crypto = require('crypto');
const { createClient } = require('redis');
const config = require('../config/env');
const logger = require('../utils/logger');

// Redis client instance
let redisClient = null;
let isConnected = false;
let connectionRetries = 0;
const MAX_RETRIES = 5;
const RETRY_DELAY_MS = 2000;

/**
 * TTL Constants (in seconds)
 */
const TTL = {
  SESSION_CACHE: 5 * 60, // 5 minutes - balance between performance and stale data risk
  GEMINI_CACHE: 60 * 60, // 1 hour - prevent accidental duplicate API calls
};

/**
 * Redis Key Prefixes for namespace isolation
 */
const KEY_PREFIX = {
  SESSION: 'session:token:',
  REMINDERS: 'reminders:pending',
  GEMINI: 'gemini:checklist:',
  ITEM_UPDATE: 'itemupdate:',
  ITEM_UPDATE_DUE: 'itemupdates:due',
};

/**
 * Initialize Redis client with connection retry logic and event handlers
 */
async function initializeRedis() {
  if (redisClient && isConnected) {
    return redisClient;
  }

  try {
    redisClient = createClient({
      url: config.redis.REDIS_URI,
      socket: {
        reconnectStrategy: (retries) => {
          if (retries > MAX_RETRIES) {
            logger.error('Redis: Max reconnection attempts reached, giving up');
            return new Error('Redis reconnection failed');
          }
          const delay = Math.min(retries * RETRY_DELAY_MS, 10000);
          logger.warn(`Redis: Reconnecting in ${delay}ms (attempt ${retries}/${MAX_RETRIES})`);
          return delay;
        },
      },
    });

    // Event handlers for monitoring connection health
    redisClient.on('connect', () => {
      logger.info('Redis: Connection established');
      connectionRetries = 0;
    });

    redisClient.on('ready', () => {
      logger.info('Redis: Client ready to accept commands');
      isConnected = true;
    });

    redisClient.on('error', (err) => {
      logger.error('Redis: Client error', { error: err.message, stack: err.stack });
      isConnected = false;
    });

    redisClient.on('end', () => {
      logger.warn('Redis: Connection closed');
      isConnected = false;
    });

    redisClient.on('reconnecting', () => {
      connectionRetries++;
      logger.info(`Redis: Attempting to reconnect (${connectionRetries})`);
    });

    await redisClient.connect();
    logger.info('Redis: Successfully connected and ready');
    return redisClient;
  } catch (error) {
    logger.error('Redis: Failed to initialize', { error: error.message });
    isConnected = false;
    return null;
  }
}

/**
 * Check if Redis is available and connected
 * @returns {boolean}
 */
function isRedisAvailable() {
  return redisClient && isConnected && redisClient.isOpen;
}

/**
 * Gracefully close Redis connection
 */
async function disconnectRedis() {
  if (redisClient && redisClient.isOpen) {
    try {
      await redisClient.quit();
      isConnected = false;
      logger.info('Redis: Gracefully disconnected');
    } catch (error) {
      logger.error('Redis: Error during disconnect', { error: error.message });
    }
  }
}

/**
 * Hash a token string using SHA-256 for cache key generation
 * Prevents token leakage in Redis logs/monitoring
 * @param {string} token - Raw Firebase ID token
 * @returns {string} Hexadecimal hash
 */
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// ========================================
// USE-CASE 1: SESSION/TOKEN CACHE
// ========================================

/**
 * Cache a verified Firebase token -> user record mapping
 * Key: hash(token), Value: JSON { id, role, firebaseUid }
 * TTL: 5 minutes (balance performance vs. stale role data)
 * 
 * @param {string} token - Raw Firebase ID token
 * @param {Object} userData - User data to cache { id, role, firebaseUid }
 * @returns {Promise<boolean>} Success status
 */
async function cacheSession(token, userData) {
  if (!isRedisAvailable()) {
    logger.warn('Redis: Session cache write skipped (Redis unavailable)');
    return false;
  }

  try {
    const key = KEY_PREFIX.SESSION + hashToken(token);
    const value = JSON.stringify({
      id: userData.id,
      role: userData.role,
      firebaseUid: userData.firebaseUid,
      email: userData.email,
      displayName: userData.displayName,
      cachedAt: Date.now(),
    });

    await redisClient.setEx(key, TTL.SESSION_CACHE, value);
    logger.debug('Redis: Session cached', { userId: userData.id, role: userData.role });
    return true;
  } catch (error) {
    logger.warn('Redis: Failed to cache session', { error: error.message });
    return false;
  }
}

/**
 * Retrieve cached session data by token
 * Returns null if not found or Redis is unavailable (caller should hit Postgres)
 * 
 * @param {string} token - Raw Firebase ID token
 * @returns {Promise<Object|null>} Cached user data or null
 */
async function getSession(token) {
  if (!isRedisAvailable()) {
    logger.debug('Redis: Session cache read skipped (Redis unavailable)');
    return null;
  }

  try {
    const key = KEY_PREFIX.SESSION + hashToken(token);
    const value = await redisClient.get(key);

    if (!value) {
      logger.debug('Redis: Session cache miss');
      return null;
    }

    const userData = JSON.parse(value);
    logger.debug('Redis: Session cache hit', { userId: userData.id });
    return userData;
  } catch (error) {
    logger.warn('Redis: Failed to read session cache', { error: error.message });
    return null;
  }
}

/**
 * Invalidate cached session(s) by user ID
 * Called when user role changes to prevent stale authorization
 * Note: This requires scanning keys, which is O(N) - acceptable for infrequent role changes
 * 
 * @param {string} userId - User UUID from Postgres
 * @returns {Promise<number>} Number of invalidated sessions
 */
async function invalidateSessionsByUserId(userId) {
  if (!isRedisAvailable()) {
    logger.debug('Redis: Session invalidation skipped (Redis unavailable)');
    return 0;
  }

  try {
    // Scan for all session keys (safe for production with cursor pagination)
    const pattern = KEY_PREFIX.SESSION + '*';
    let cursor = 0;
    let deletedCount = 0;

    do {
      const result = await redisClient.scan(cursor, {
        MATCH: pattern,
        COUNT: 100,
      });
      cursor = result.cursor;
      const keys = result.keys;

      // Check each key's value for matching userId
      for (const key of keys) {
        try {
          const value = await redisClient.get(key);
          if (value) {
            const userData = JSON.parse(value);
            if (userData.id === userId) {
              await redisClient.del(key);
              deletedCount++;
            }
          }
        } catch (err) {
          // Skip malformed entries
          logger.debug('Redis: Skipping malformed session key', { key });
        }
      }
    } while (cursor !== 0);

    logger.info('Redis: Invalidated sessions for role change', { userId, count: deletedCount });
    return deletedCount;
  } catch (error) {
    logger.warn('Redis: Failed to invalidate sessions', { userId, error: error.message });
    return 0;
  }
}

/**
 * Invalidate a specific session by token
 * Called on explicit logout
 * 
 * @param {string} token - Raw Firebase ID token
 * @returns {Promise<boolean>} Success status
 */
async function invalidateSession(token) {
  if (!isRedisAvailable()) {
    logger.debug('Redis: Session invalidation skipped (Redis unavailable)');
    return false;
  }

  try {
    const key = KEY_PREFIX.SESSION + hashToken(token);
    const deleted = await redisClient.del(key);
    logger.debug('Redis: Session invalidated', { deleted: deleted > 0 });
    return deleted > 0;
  } catch (error) {
    logger.warn('Redis: Failed to invalidate session', { error: error.message });
    return false;
  }
}

// ========================================
// USE-CASE 2: REMINDER SCHEDULING QUEUE
// ========================================

/**
 * Add a checklist item reminder to the pending queue
 * Uses Redis ZSET with score = due_at unix timestamp (seconds)
 * Worker (built in Prompt 11) will poll this queue
 * 
 * @param {string} checklistItemId - UUID of checklist_items row
 * @param {Date|number} dueAt - Reminder due date (Date object or unix timestamp in seconds)
 * @returns {Promise<boolean>} Success status
 */
async function scheduleReminder(checklistItemId, dueAt) {
  if (!isRedisAvailable()) {
    logger.warn('Redis: Reminder scheduling skipped (Redis unavailable)', { checklistItemId });
    return false;
  }

  try {
    const score = typeof dueAt === 'number' ? dueAt : Math.floor(dueAt.getTime() / 1000);
    await redisClient.zAdd(KEY_PREFIX.REMINDERS, {
      score,
      value: checklistItemId,
    });
    logger.debug('Redis: Reminder scheduled', { checklistItemId, dueAt: new Date(score * 1000).toISOString() });
    return true;
  } catch (error) {
    logger.warn('Redis: Failed to schedule reminder', { checklistItemId, error: error.message });
    return false;
  }
}

/**
 * Remove a reminder from the pending queue
 * Called when checklist item is completed or deleted
 * 
 * @param {string} checklistItemId - UUID of checklist_items row
 * @returns {Promise<boolean>} Success status
 */
async function cancelReminder(checklistItemId) {
  if (!isRedisAvailable()) {
    logger.debug('Redis: Reminder cancellation skipped (Redis unavailable)');
    return false;
  }

  try {
    const removed = await redisClient.zRem(KEY_PREFIX.REMINDERS, checklistItemId);
    logger.debug('Redis: Reminder cancelled', { checklistItemId, removed: removed > 0 });
    return removed > 0;
  } catch (error) {
    logger.warn('Redis: Failed to cancel reminder', { checklistItemId, error: error.message });
    return false;
  }
}

/**
 * Fetch reminders due before a given timestamp (for worker polling)
 * Returns array of checklist item IDs sorted by due date (earliest first)
 * 
 * @param {Date|number} beforeTimestamp - Fetch reminders due before this time (Date or unix seconds)
 * @param {number} limit - Maximum number of reminders to fetch (default: 100)
 * @returns {Promise<Array<{checklistItemId: string, dueAt: number}>>} Array of reminder objects
 */
async function getDueReminders(beforeTimestamp = Date.now(), limit = 100) {
  if (!isRedisAvailable()) {
    logger.debug('Redis: Due reminders fetch skipped (Redis unavailable)');
    return [];
  }

  try {
    const maxScore = typeof beforeTimestamp === 'number' && beforeTimestamp < 10000000000
      ? beforeTimestamp // Already in seconds
      : Math.floor(beforeTimestamp.getTime() / 1000); // Convert Date to seconds

    const results = await redisClient.zRangeByScoreWithScores(
      KEY_PREFIX.REMINDERS,
      '-inf',
      maxScore,
      {
        LIMIT: { offset: 0, count: limit },
      }
    );

    const reminders = results.map((item) => ({
      checklistItemId: item.value,
      dueAt: item.score,
    }));

    logger.debug('Redis: Fetched due reminders', { count: reminders.length });
    return reminders;
  } catch (error) {
    logger.warn('Redis: Failed to fetch due reminders', { error: error.message });
    return [];
  }
}

/**
 * Get count of pending reminders in the queue
 * Useful for monitoring/metrics
 * 
 * @returns {Promise<number>} Count of pending reminders
 */
async function getReminderCount() {
  if (!isRedisAvailable()) {
    return 0;
  }

  try {
    const count = await redisClient.zCard(KEY_PREFIX.REMINDERS);
    return count;
  } catch (error) {
    logger.warn('Redis: Failed to get reminder count', { error: error.message });
    return 0;
  }
}

// ========================================
// USE-CASE 3: GEMINI RESPONSE CACHE
// ========================================

/**
 * Decision: INCLUDE Gemini response cache
 * 
 * Reasoning:
 * - Low complexity: Just two functions (get/set with TTL)
 * - High value: Prevents wasted API quota from accidental duplicate requests
 * - Safe: BRD content hash is deterministic, cache miss = normal flow
 * - 1-hour TTL is short enough that stale data risk is minimal
 * - Tradeoff: ~50 lines of code for potentially significant cost savings
 * 
 * Implementation uses SHA-256 hash of BRD content as key to ensure:
 * - Identical BRD content = cache hit
 * - Any BRD modification = cache miss (correct behavior)
 */

/**
 * Generate cache key from BRD content
 * Uses SHA-256 hash to create deterministic key from content
 * 
 * @param {string} brdContent - Full BRD text content
 * @returns {string} Cache key
 */
function generateBrdCacheKey(brdContent) {
  const hash = crypto.createHash('sha256').update(brdContent.trim()).digest('hex');
  return KEY_PREFIX.GEMINI + hash;
}

/**
 * Cache Gemini-generated checklist for a BRD
 * Prevents duplicate API calls for same BRD content within 1 hour
 * 
 * @param {string} brdContent - Full BRD text content (used to generate cache key)
 * @param {Object} checklistData - Generated checklist structure from Gemini
 * @returns {Promise<boolean>} Success status
 */
async function cacheGeminiResponse(brdContent, checklistData) {
  if (!isRedisAvailable()) {
    logger.debug('Redis: Gemini cache write skipped (Redis unavailable)');
    return false;
  }

  try {
    const key = generateBrdCacheKey(brdContent);
    const value = JSON.stringify({
      checklist: checklistData,
      cachedAt: Date.now(),
    });

    await redisClient.setEx(key, TTL.GEMINI_CACHE, value);
    logger.info('Redis: Gemini response cached', { keyHash: key.slice(-12) });
    return true;
  } catch (error) {
    logger.warn('Redis: Failed to cache Gemini response', { error: error.message });
    return false;
  }
}

/**
 * Retrieve cached Gemini response for a BRD
 * Returns null if not found or Redis unavailable (caller should call Gemini API)
 * 
 * @param {string} brdContent - Full BRD text content (used to generate cache key)
 * @returns {Promise<Object|null>} Cached checklist data or null
 */
async function getGeminiResponse(brdContent) {
  if (!isRedisAvailable()) {
    logger.debug('Redis: Gemini cache read skipped (Redis unavailable)');
    return null;
  }

  try {
    const key = generateBrdCacheKey(brdContent);
    const value = await redisClient.get(key);

    if (!value) {
      logger.debug('Redis: Gemini cache miss');
      return null;
    }

    const data = JSON.parse(value);
    logger.info('Redis: Gemini cache hit', { keyHash: key.slice(-12), age: Date.now() - data.cachedAt });
    return data.checklist;
  } catch (error) {
    logger.warn('Redis: Failed to read Gemini cache', { error: error.message });
    return null;
  }
}

// ========================================
// REMINDER FAILURE TRACKING
// ========================================

/**
 * Increment failure count for a reminder
 * Used to track repeated email send failures (Error Resilience requirement)
 * After 5 failures, system logs 'reminder.failed_repeatedly' to audit_logs
 * 
 * @param {string} checklistItemId - Checklist item UUID
 * @returns {Promise<number>} Current failure count
 */
async function incrementReminderFailureCount(checklistItemId) {
  if (!isRedisAvailable()) {
    logger.warn('Redis: Cannot increment failure count, client not connected');
    return 0;
  }

  try {
    const key = `reminder:failures:${checklistItemId}`;
    const count = await redisClient.incr(key);
    
    // Set expiry to 7 days (failure counts should not persist indefinitely)
    await redisClient.expire(key, 7 * 24 * 60 * 60);
    
    logger.debug('Redis: Incremented reminder failure count', {
      checklistItemId,
      count,
    });
    
    return count;
  } catch (error) {
    logger.error('Redis: Failed to increment reminder failure count', {
      checklistItemId,
      error: error.message,
    });
    return 0;
  }
}

/**
 * Clear failure count for a reminder
 * Called after successful email send
 * 
 * @param {string} checklistItemId - Checklist item UUID
 */
async function clearReminderFailureCount(checklistItemId) {
  if (!isRedisAvailable()) {
    return;
  }

  try {
    const key = `reminder:failures:${checklistItemId}`;
    await redisClient.del(key);
    
    logger.debug('Redis: Cleared reminder failure count', {
      checklistItemId,
    });
  } catch (error) {
    logger.error('Redis: Failed to clear reminder failure count', {
      checklistItemId,
      error: error.message,
    });
  }
}

/**
 * Get current failure count for a reminder
 * 
 * @param {string} checklistItemId - Checklist item UUID
 * @returns {Promise<number>} Current failure count
 */
async function getReminderFailureCount(checklistItemId) {
  if (!isRedisAvailable()) {
    return 0;
  }

  try {
    const key = `reminder:failures:${checklistItemId}`;
    const count = await redisClient.get(key);
    return count ? parseInt(count, 10) : 0;
  } catch (error) {
    logger.error('Redis: Failed to get reminder failure count', {
      checklistItemId,
      error: error.message,
    });
    return 0;
  }
}

// ========================================
// HEALTH CHECK
// ========================================

/**
 * Check Redis connection health
 * Used by /api/v1/health endpoint
 * 
 * @returns {Promise<{status: string, latency?: number, error?: string}>}
 */
async function healthCheck() {
  if (!isRedisAvailable()) {
    return {
      status: 'disconnected',
      error: 'Redis client not connected',
    };
  }

  try {
    const start = Date.now();
    await redisClient.ping();
    const latency = Date.now() - start;

    return {
      status: 'healthy',
      latency,
    };
  } catch (error) {
    return {
      status: 'error',
      error: error.message,
    };
  }
}

// ========================================
// EXPORTS
// ========================================

/**
 * Coalescing store for "checklist item updated" emails.
 * One JSON payload per (item, assignee); a sorted set holds when each window closes.
 */
async function getItemUpdatePending(itemId, assigneeId) {
  if (!isRedisAvailable()) return null;
  try {
    const raw = await redisClient.get(`${KEY_PREFIX.ITEM_UPDATE}${itemId}:${assigneeId}`);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    logger.warn('Redis: Failed to read pending item update', { itemId, error: error.message });
    return null;
  }
}

/**
 * Store the merged payload. The window's close time is set on first write only.
 * @returns {Promise<boolean>} false when Redis is unavailable (caller sends now)
 */
async function setItemUpdatePending(itemId, assigneeId, payload, windowSec = 300) {
  if (!isRedisAvailable()) return false;
  try {
    const member = `${itemId}:${assigneeId}`;
    await redisClient.set(`${KEY_PREFIX.ITEM_UPDATE}${member}`, JSON.stringify(payload), { EX: windowSec * 4 });
    await redisClient.zAdd(KEY_PREFIX.ITEM_UPDATE_DUE, { score: Date.now() + windowSec * 1000, value: member }, { NX: true });
    return true;
  } catch (error) {
    logger.warn('Redis: Failed to queue item update', { itemId, error: error.message });
    return false;
  }
}

/**
 * Remove and return every payload whose window has closed.
 */
async function popDueItemUpdates(nowMs = Date.now()) {
  if (!isRedisAvailable()) return [];
  try {
    const members = await redisClient.zRangeByScore(KEY_PREFIX.ITEM_UPDATE_DUE, 0, nowMs);
    const due = [];
    for (const member of members) {
      const removed = await redisClient.zRem(KEY_PREFIX.ITEM_UPDATE_DUE, member);
      if (!removed) continue; // another worker took it
      const key = `${KEY_PREFIX.ITEM_UPDATE}${member}`;
      const raw = await redisClient.get(key);
      await redisClient.del(key);
      if (!raw) continue;
      const [itemId, assigneeId] = member.split(':');
      due.push({ itemId, assigneeId, payload: JSON.parse(raw) });
    }
    return due;
  } catch (error) {
    logger.warn('Redis: Failed to pop due item updates', { error: error.message });
    return [];
  }
}

module.exports = {
  getItemUpdatePending,
  setItemUpdatePending,
  popDueItemUpdates,
  // Initialization
  initializeRedis,
  disconnectRedis,
  isRedisAvailable,
  getClient: () => redisClient,
  healthCheck,

  // Session/Token Cache (Use-case 1)
  cacheSession,
  getSession,
  invalidateSession,
  invalidateSessionsByUserId,

  // Reminder Queue (Use-case 2)
  scheduleReminder,
  cancelReminder,
  getDueReminders,
  getReminderCount,
  incrementReminderFailureCount,
  clearReminderFailureCount,
  getReminderFailureCount,

  // Gemini Response Cache (Use-case 3)
  cacheGeminiResponse,
  getGeminiResponse,

  // Utilities (for testing/debugging)
  hashToken,
  generateBrdCacheKey,
};
