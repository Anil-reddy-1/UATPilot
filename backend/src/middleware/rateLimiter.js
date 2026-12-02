/**
 * Rate Limiting Middleware
 * Implements tiered rate limiting for UATPilot API:
 * - General API rate limit: 300 requests per 15 minutes per IP
 * - Strict limits on expensive endpoints (Gemini, sign-off decisions)
 *
 * Security Rationale:
 * - Prevents abuse and runaway API costs from Gemini calls
 * - Protects critical business decision endpoints (sign-off approval)
 * - Generous general limit suitable for internal enterprise tool
 */

const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const logger = require("../utils/logger");

/**
 * General API rate limiter
 * Applied to all /api/v1 routes
 * 300 requests per 15 minutes per IP (20 req/min average)
 */
const generalApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300, // Limit each IP to 300 requests per windowMs
  message: {
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message:
        "Too many requests from this IP, please try again after 15 minutes.",
    },
  },
  standardHeaders: true, // Return rate limit info in `RateLimit-*` headers
  legacyHeaders: false, // Disable `X-RateLimit-*` headers
  handler: (req, res) => {
    logger.warn("Rate limit exceeded", {
      ip: req.ip,
      path: req.path,
      limit: "general",
    });
    res.status(429).json({
      error: {
        code: "RATE_LIMIT_EXCEEDED",
        message:
          "Too many requests from this IP, please try again after 15 minutes.",
      },
    });
  },
});

function getRateLimitKey(req) {
  if (req.user && req.user.id) {
    return `user:${req.user.id}`;
  }

  return `ip:${ipKeyGenerator(req)}`;
}

/**
 * Create a user-based rate limiter (uses Firebase UID from req.user)
 * Falls back to IP if user is not authenticated
 * @param {number} windowMs - Time window in milliseconds
 * @param {number} max - Maximum number of requests per window
 * @param {string} limitName - Name for logging purposes
 */
function createUserRateLimiter(windowMs, max, limitName) {
  return rateLimit({
    windowMs,
    max,
    // Key by user ID if authenticated, otherwise by IP
    keyGenerator: (req) => getRateLimitKey(req),
    message: {
      error: {
        code: "RATE_LIMIT_EXCEEDED",
        message: `Too many ${limitName} requests. Please try again later.`,
      },
    },
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      const identifier = getRateLimitKey(req);
      logger.warn(`Rate limit exceeded: ${limitName}`, {
        identifier,
        path: req.path,
        limit: limitName,
      });
      res.status(429).json({
        error: {
          code: "RATE_LIMIT_EXCEEDED",
          message: `Too many ${limitName} requests. Please try again later.`,
        },
      });
    },
  });
}

/**
 * Strict rate limiter for Gemini AI endpoints
 * Applied to:
 * - POST /api/v1/brds/:id/generate-checklist (FR-002)
 * - POST /api/v1/checklists/:id/generate-signoff (FR-009)
 *
 * Limit: 10 requests per hour per user
 * Rationale: Gemini API calls are expensive; prevent runaway costs from bugs/abuse
 */
const geminiEndpointLimiter = createUserRateLimiter(
  60 * 60 * 1000, // 1 hour
  10, // 10 requests per hour per user
  "AI generation",
);

/**
 * Strict rate limiter for sign-off decision endpoint
 * Applied to:
 * - PATCH /api/v1/signoffs/:id/decision (BR-002 enforcement)
 *
 * Limit: 10 requests per hour per user
 * Rationale: This is the critical human approval gate; prevent accidental rapid-fire
 * approvals and protect against potential automation attempts
 */
const signoffDecisionLimiter = createUserRateLimiter(
  60 * 60 * 1000, // 1 hour
  10, // 10 decisions per hour per user
  "sign-off decision",
);

/**
 * Moderate rate limiter for issue reporting
 * Applied to:
 * - POST /api/v1/checklist-items/:id/issues
 *
 * Limit: 30 requests per hour per user
 * Rationale: Prevent spam/abuse of issue creation (which triggers Jira sync)
 */
const issueReportLimiter = createUserRateLimiter(
  60 * 60 * 1000, // 1 hour
  30, // 30 issue reports per hour per user
  "issue report",
);

/**
 * Jira webhooks: keyed by IP, generous (Jira can burst during bulk edits).
 */
const jiraWebhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMIT_EXCEEDED", message: "Too many webhook deliveries" } },
});

/**
 * Project chat. Mounted ahead of the general per-IP limiter: the chat tab polls
 * every few seconds, which would otherwise eat the shared 300/15min budget.
 * Keyed per user (authenticate runs first).
 */
const chatReadLimiter = createUserRateLimiter(
  15 * 60 * 1000,
  900, // ~1 req/s sustained: a couple of open tabs polling every 4s
  "chat",
);
const chatWriteLimiter = createUserRateLimiter(
  60 * 1000,
  30, // 30 messages/deletes per minute per user
  "chat message",
);

/**
 * User-to-user email: 30 messages per hour per user, so the feature can't be
 * used to spam colleagues or burn the Brevo sending quota.
 */
const directMessageLimiter = createUserRateLimiter(60 * 60 * 1000, 30, "email");

module.exports = {
  directMessageLimiter,
  chatReadLimiter,
  chatWriteLimiter,
  jiraWebhookLimiter,
  generalApiLimiter,
  geminiEndpointLimiter,
  signoffDecisionLimiter,
  issueReportLimiter,
};
