# Redis Usage Documentation

## Overview

Redis is configured in Docker and used for three specific use-cases in UATPilot. Redis is **never** the source of truth — Postgres is. If Redis is unavailable, the application degrades gracefully (logs warnings and falls back to Postgres).

## Use-Cases


### 1. Session/Token Cache

**Purpose**: Cache verified Firebase ID token → user record mappings to avoid hitting Postgres on every authenticated request.

**TTL**: 5 minutes (balances performance vs. stale data risk)

**Key Format**: `session:token:<SHA256(token)>`

**Value**: JSON object with user data:
```json
{
  "id": "uuid",
  "role": "business_user",
  "firebaseUid": "firebase_uid",
  "email": "user@example.com",
  "displayName": "User Name",
  "cachedAt": 1234567890
}
```

**How it works**:
1. Request comes in with Bearer token
2. Check Redis cache for token hash
3. **Cache hit**: Attach cached user to `req.user`, skip Firebase + Postgres
4. **Cache miss**: Verify with Firebase, query Postgres, cache result
5. **Cache invalidation**: When user role changes, all sessions for that user are invalidated

**Integration points**:
- `src/middleware/auth.js` - authenticate() middleware
- `src/services/userService.js` - updateUserProfile() invalidates on role change

**Code example**:
```javascript
const redisService = require('./services/redisService');

// Cache a session after Firebase verification + Postgres lookup
await redisService.cacheSession(token, {
  id: user.id,
  role: user.role,
  firebaseUid: user.firebaseUid,
  email: user.email,
  displayName: user.displayName,
});

// Retrieve cached session
const cachedUser = await redisService.getSession(token);

// Invalidate sessions on role change
await redisService.invalidateSessionsByUserId(userId);

// Invalidate specific session on logout
await redisService.invalidateSession(token);
```

---

### 2. Reminder Scheduling Queue

**Purpose**: Track pending checklist item reminders in a sorted queue. A worker (to be built in Prompt 11) will poll this queue to send notifications.

**Data Structure**: Redis ZSET (sorted set)

**Key**: `reminders:pending`

**Score**: Due date as Unix timestamp (seconds)

**Member**: Checklist item UUID

**How it works**:
1. When checklist item with due date is created → `scheduleReminder(itemId, dueAt)`
2. Worker polls `getDueReminders(now)` every minute
3. Worker sends reminders and removes from queue
4. When item is completed/deleted → `cancelReminder(itemId)`

**Integration points**:
- `src/services/reminderService.js` - Business logic wrapper
- Future: Worker process (Prompt 11) will poll and send reminders

**Code example**:
```javascript
const redisService = require('./services/redisService');

// Schedule a reminder
await redisService.scheduleReminder(
  checklistItemId,
  new Date('2025-12-01T10:00:00Z')
);

// Cancel a reminder
await redisService.cancelReminder(checklistItemId);

// Worker: Fetch reminders due now or in the past
const dueReminders = await redisService.getDueReminders(Date.now(), 100);
// Returns: [{ checklistItemId: 'uuid', dueAt: 1234567890 }, ...]

// Get count of pending reminders
const count = await redisService.getReminderCount();
```

---

### 3. Gemini Response Cache

**Purpose**: Prevent duplicate Gemini API calls for the same BRD content within 1 hour. If a user accidentally clicks "Generate Checklist" twice, the second request returns cached results instead of burning API quota.

**TTL**: 1 hour (short enough that stale data risk is minimal)

**Key Format**: `gemini:checklist:<SHA256(brd_content)>`

**Value**: JSON object with generated checklist

**Decision**: **INCLUDED** despite being optional

**Reasoning**:
- ✅ Low complexity: Only 2 functions (get/set with TTL)
- ✅ High value: Prevents wasted API quota on accidental duplicate requests
- ✅ Safe: BRD content hash is deterministic, cache miss = normal flow
- ✅ 1-hour TTL minimizes stale data risk
- ✅ Tradeoff: ~50 lines of code for significant cost savings

**How it works**:
1. User requests checklist generation for BRD
2. Check Redis cache by SHA-256 hash of BRD content
3. **Cache hit**: Return cached checklist immediately
4. **Cache miss**: Call Gemini API, generate checklist, cache result
5. Cache key automatically changes if BRD content is modified (correct behavior)

**Integration points**:
- `src/services/geminiCacheService.js` - Wrapper around Gemini API calls
- Future: BRD checklist generation endpoint will use this

**Code example**:
```javascript
const geminiCacheService = require('./services/geminiCacheService');

// Wrapper pattern: checks cache, calls generator on miss
const checklist = await geminiCacheService.generateWithCache(
  brdContent,
  async (content) => {
    // This function only runs on cache miss
    return await callGeminiAPI(content);
  }
);

if (checklist.fromCache) {
  console.log('Returned cached result - saved API quota!');
}

// Direct cache check without generating
const cached = await geminiCacheService.checkCache(brdContent);
```

---

## Graceful Degradation

**Core principle**: Redis is an optimization, not a dependency. The app must work without it.

**Implementation**:
- All Redis operations wrapped in try-catch
- If Redis is unavailable, log warning and continue
- Session cache miss → hit Postgres (slower but correct)
- Reminder scheduling failure → logged but doesn't break checklist creation
- Gemini cache miss → calls API directly (normal flow)

**Connection resilience**:
- Automatic reconnection with exponential backoff
- Max 5 retry attempts with 2-10 second delays
- Event handlers log connection state changes
- `isRedisAvailable()` check before every operation

**Example error handling**:
```javascript
async function cacheSession(token, userData) {
  if (!isRedisAvailable()) {
    logger.warn('Redis unavailable - skipping cache write');
    return false; // Caller continues normally
  }

  try {
    await redisClient.setEx(key, TTL, value);
    return true;
  } catch (error) {
    logger.warn('Redis operation failed', { error: error.message });
    return false; // Caller continues normally
  }
}
```

---

## Health Monitoring

Health endpoint at `/api/v1/health` checks both Postgres and Redis:

```bash
GET /api/v1/health
```

**Response** (200 OK if both healthy, 503 Service Unavailable if degraded):
```json
{
  "status": "healthy",
  "timestamp": "2025-08-05T10:30:00.000Z",
  "services": {
    "postgres": {
      "status": "healthy",
      "latency": 12
    },
    "redis": {
      "status": "healthy",
      "latency": 3
    }
  }
}
```

If Redis is down, status becomes `"degraded"` but HTTP 200 is still returned (app is functional).

---

## Module Structure

```
backend/src/
├── services/
│   ├── redisService.js          # Core Redis client with typed helpers
│   ├── reminderService.js       # Business logic for reminder scheduling
│   └── geminiCacheService.js    # Wrapper for Gemini API caching
├── middleware/
│   └── auth.js                  # Session cache integration
└── config/
    └── redis.js                 # (Deprecated) Legacy config
```

**Import pattern**:
```javascript
// Always import the service, never the raw client
const redisService = require('./services/redisService');
```

**Do NOT do this**:
```javascript
// ❌ Wrong - don't import raw client
const { redisClient } = require('./config/redis');
await redisClient.set('key', 'value'); // No error handling, no logging
```

---

## Configuration

**Environment variable**:
```env
REDIS_URI=redis://redis:6379
```

**Docker setup** (already configured in `docker-compose.yaml`):
```yaml
redis:
  image: redis:alpine
  ports:
    - "6379:6379"
```

---

## Testing Checklist

When Redis integration is complete, verify:

- [ ] App starts successfully with Redis running
- [ ] App starts successfully with Redis stopped (graceful degradation)
- [ ] Session cache hit reduces Postgres queries (check logs)
- [ ] Role change invalidates cached sessions
- [ ] Reminders can be scheduled and retrieved
- [ ] Gemini cache prevents duplicate API calls
- [ ] `/api/v1/health` reports Redis status correctly
- [ ] SIGINT/SIGTERM cleanly disconnects Redis

---

## Future Work

**Prompt 11 - Reminder Worker**:
- Background process that polls `getDueReminders()` every minute
- Sends notifications (email/in-app) for due checklist items
- Removes processed reminders from queue
- Handles failures/retries
