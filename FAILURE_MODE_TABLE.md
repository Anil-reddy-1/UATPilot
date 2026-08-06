# Error Handling & Resilience - Failure Mode Table

## External Dependencies Failure Behavior

| Dependency | Failure Scenario | Current Behavior | Required Behavior (Per Prompt) | Status | Implementation |
|------------|------------------|------------------|--------------------------------|--------|----------------|
| **Gemini API** | Network timeout / 5xx error | ❌ Throws generic error | ✅ Return 502, allow manual retry | ✅ IMPLEMENTED | checklistService.js catches and wraps in ServiceUnavailableError (502) |
| **Gemini API** | Invalid JSON response | ❌ Throws parse error | ✅ Retry once, then fail loudly | ✅ IMPLEMENTED | geminiService.js has retry logic with validation |
| **Jira API** | Network failure / auth error | ✅ Keeps local record, marks sync failed | ✅ Keep local, mark failed, provide manual retry | ⚠️ PARTIAL | issueService.js keeps local; **NEED manual retry endpoint** |
| **Jira API** | Issue creation success but status sync fails later | ✅ Marks jira_sync_status='failed' | ✅ Keep local, mark failed | ✅ IMPLEMENTED | issueService.js handles this |
| **Brevo (Email)** | Send failure | ✅ Logs error, continues | ✅ Log + retry next cycle | ✅ IMPLEMENTED | reminderService.js logs and continues |
| **Brevo (Email)** | 5+ consecutive failures for one item | ❌ Silent continued retries | ✅ Log audit entry 'reminder.failed_repeatedly' | ❌ NOT IMPLEMENTED | **NEED max-retry tracking** |
| **Firebase Auth** | Token invalid / expired | ✅ Middleware returns 401 | ✅ Return 401, client re-authenticates | ✅ IMPLEMENTED | auth.js middleware |
| **PostgreSQL** | Connection lost | ❌ Throws raw DB error | ✅ Return 503, log full details server-side | ⚠️ NEEDS REVIEW | errorHandler.js needs DB error sanitization |
| **PostgreSQL** | Query error (constraint violation) | ❌ Exposes DB details | ✅ Return 400/409, sanitize message | ⚠️ NEEDS REVIEW | errorHandler.js needs constraint error mapping |
| **Redis** | Connection lost | ✅ Logs warning, continues without cache | ✅ Degrade gracefully, log warning | ✅ IMPLEMENTED | redisService.js handles disconnection |
| **Redis** | Reminder scheduling fails | ✅ Logs error, continues | ✅ Log error, don't block main flow | ✅ IMPLEMENTED | checklistService.js catches Redis errors |

---

## Module-Specific Error Handling

### 1. BRD Processing (brdService.js)

| Scenario | Current Behavior | Required Behavior | Status |
|----------|------------------|-------------------|--------|
| Unparseable file (corrupt PDF, unsupported format) | ✅ Sets status='failed', returns 422, **file retained** | ✅ status='failed', 422 response, file retained for manual inspection | ✅ IMPLEMENTED |
| Text extraction timeout | ✅ Catches error, sets status='failed', logs error | ✅ Same behavior | ✅ IMPLEMENTED |
| File size exceeds limit | ✅ Returns 400 before storage | ✅ Same behavior | ✅ IMPLEMENTED |
| Storage write fails | ✅ Cleans up temp file, throws error | ✅ Same behavior | ✅ IMPLEMENTED |

**Verification:** BRD processing correctly handles unparseable files per requirement (status='failed', 422, file retained).

---

### 2. AI Checklist Generator (checklistService.js)

| Scenario | Current Behavior | Required Behavior | Status |
|----------|------------------|-------------------|--------|
| Gemini API network error | ✅ Throws ServiceUnavailableError (502) | ✅ Retry once, then fail loudly with 502 | ✅ IMPLEMENTED |
| Gemini returns invalid JSON | ✅ geminiService.js validates and retries | ✅ Retry once, then fail loudly | ✅ IMPLEMENTED |
| Gemini timeout | ✅ Throws ServiceUnavailableError | ✅ Same behavior | ✅ IMPLEMENTED |
| BRD raw_text is null | ✅ Returns 400 before Gemini call | ✅ Same behavior | ✅ IMPLEMENTED |

**Verification:** AI checklist generator has retry-once-then-fail-loudly logic in geminiService.js. ✅

---

### 3. Reminder Engine (reminderService.js)

| Scenario | Current Behavior | Required Behavior | Status |
|----------|------------------|-------------------|--------|
| Brevo API failure (single) | ✅ Logs error, continues to next reminder | ✅ Log + retry next cycle | ✅ IMPLEMENTED |
| Brevo API 5+ consecutive failures for one item | ❌ Silent continued retries | ✅ Log audit entry 'reminder.failed_repeatedly' after 5 failed attempts | ❌ NOT IMPLEMENTED |
| Redis connection lost during processing | ✅ Catches error, logs, continues | ✅ Same behavior | ✅ IMPLEMENTED |
| Database query fails | ✅ Catches error, logs, stops worker | ✅ Log error, stop worker gracefully | ✅ IMPLEMENTED |

**Action Required:** Add max-retry-count tracking (5 attempts) with audit_logs entry 'reminder.failed_repeatedly'.

---

### 4. Jira Integration (jiraService.js + issueService.js)

| Scenario | Current Behavior | Required Behavior | Status |
|----------|------------------|-------------------|--------|
| Jira API auth failure | ✅ Logs error, keeps local record, marks sync failed | ✅ Keep local, mark failed, allow manual retry | ⚠️ PARTIAL |
| Jira API timeout | ✅ Same as above | ✅ Same as above | ⚠️ PARTIAL |
| Jira issue created but key not returned | ✅ Logs error, keeps local record | ✅ Same behavior | ✅ IMPLEMENTED |
| Manual retry after initial failure | ❌ No endpoint exists | ✅ POST /api/v1/issues/:id/retry-jira-sync (admin only) | ❌ NOT IMPLEMENTED |

**Action Required:** Create POST /api/v1/issues/:id/retry-jira-sync endpoint for admin manual recovery.

---

### 5. Sign-Off Generator (signoffService.js)

| Scenario | Current Behavior | Required Behavior | Status |
|----------|------------------|-------------------|--------|
| BR-001 validation fails | ✅ Returns 409 before Gemini call | ✅ Same behavior (fail-fast) | ✅ IMPLEMENTED |
| Gemini API network/5xx failure | ✅ Catches error, throws with message | ✅ Return 502, let pm_ba retry manually (no auto-retry) | ✅ IMPLEMENTED |
| Gemini timeout | ✅ Same as above | ✅ Same as above | ✅ IMPLEMENTED |

**Verification:** Sign-off generator correctly returns 502 on Gemini failure (manual trigger, no auto-retry needed). ✅

---

### 6. Global Error Handler (errorHandler.js)

| Scenario | Current Behavior | Required Behavior | Status |
|----------|------------------|-------------------|--------|
| Uncaught error in route | ⚠️ May leak stack trace | ✅ Log full details server-side, return generic message + error code to client | ⚠️ NEEDS REVIEW |
| Database constraint violation | ⚠️ May expose DB details | ✅ Map to 409 Conflict with sanitized message | ⚠️ NEEDS REVIEW |
| Database connection error | ⚠️ May expose DB connection string | ✅ Return 503 with generic "Database unavailable" message | ⚠️ NEEDS REVIEW |
| Production vs development | ❓ Unknown | ✅ Production: sanitized errors only; Development: full stack traces | ⚠️ NEEDS REVIEW |

**Action Required:** Review and harden errorHandler.js to prevent information leakage in production.

---

## Summary of Required Changes

### ✅ Already Implemented (No Changes Needed)
1. BRD processing error handling (status='failed', 422, file retained)
2. AI checklist generator retry logic (retry-once-then-fail-loudly)
3. Sign-off generator Gemini error handling (502, manual retry)
4. Jira local record + sync failure marking
5. Redis graceful degradation
6. Brevo single-failure logging

### ❌ Needs Implementation
1. **Reminder Engine:** Add max-retry-count (5 attempts) with 'reminder.failed_repeatedly' audit entry
2. **Jira Integration:** Create POST /api/v1/issues/:id/retry-jira-sync endpoint (admin only)
3. **Global Error Handler:** Review and harden to prevent DB error leakage in production

---

## Error Response Format Standard

All error responses follow this format (from response.js utility):

```javascript
{
  "error": {
    "code": "ERROR_CODE",           // Machine-readable error code
    "message": "Human-readable...",  // User-facing message (sanitized in production)
    "data": { ... }                  // Optional context (only in development)
  }
}
```

### Error Code Mapping

| HTTP Status | Error Type | Example Codes |
|-------------|------------|---------------|
| 400 | BadRequestError | INVALID_INPUT, INVALID_TRANSITION |
| 401 | UnauthorizedError | TOKEN_EXPIRED, AUTH_REQUIRED |
| 403 | ForbiddenError | INSUFFICIENT_PERMISSIONS |
| 404 | NotFoundError | RESOURCE_NOT_FOUND |
| 409 | ConflictError | SIGNOFF_PRECONDITIONS_NOT_MET, DUPLICATE_RESOURCE |
| 422 | UnprocessableEntityError | EXTRACTION_FAILED, INVALID_FILE_FORMAT |
| 502 | BadGatewayError | GEMINI_API_ERROR, JIRA_API_ERROR |
| 503 | ServiceUnavailableError | DATABASE_UNAVAILABLE, CACHE_UNAVAILABLE |

---

## Failure Recovery Procedures

### For Administrators

1. **Jira Sync Failures:** Use POST /api/v1/issues/:id/retry-jira-sync to manually retry
2. **Repeated Reminder Failures:** Check audit_logs for 'reminder.failed_repeatedly' entries, investigate Brevo config
3. **BRD Extraction Failures:** Check brds table for status='failed', download file for manual inspection
4. **Gemini API Outages:** Users can retry checklist generation manually (button in UI)

### For Users

1. **Checklist Generation Fails:** Error message provides BRD ID for reference, user can retry
2. **Sign-Off Generation Fails:** Error message explains BR-001 requirements (incomplete items, open issues)
3. **Issue Jira Sync Fails:** Issue is saved locally, sync failure is visible in UI, admin can retry
