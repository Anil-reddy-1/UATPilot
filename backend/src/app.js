const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const pool = require("./config/db.js");
const redisService = require("./services/redisService");
const { errorHandler, notFoundHandler } = require("./middleware/errorHandler.js");
const { success } = require("./utils/response.js");
const userRoutes = require("./routes/user.routes.js");
const brdRoutes = require("./routes/brd.routes.js");
const statsRoutes = require("./routes/stats.routes.js");
const checklistRoutes = require("./routes/checklist.routes.js");
const issueRoutes = require("./routes/issue.routes.js");
const signoffRoutes = require("./routes/signoff.routes.js");
const auditLogRoutes = require("./routes/auditLog.routes.js");
const notificationRoutes = require("./routes/notification.routes.js");
const projectRoutes = require("./routes/project.routes.js");
const checklistGroupRoutes = require("./routes/checklistGroup.routes.js");
const logger = require("./utils/logger");

dotenv.config();

const app = express();

// Middleware
// Behind nginx: use X-Forwarded-For so rate limits key on the real client
app.set("trust proxy", 1);

// Webhooks parse their own (larger, raw-preserving) bodies in webhook.routes.js
const jsonParser = express.json();
app.use((req, res, next) => (req.path.startsWith("/api/v1/webhooks") ? next() : jsonParser(req, res, next)));
app.use(cors());

const requestLogger = require("./middleware/requestLogger");
app.use(requestLogger);

// Rate limiting middleware - applied to all API routes
// Inbound webhooks: own limiter, mounted before the general per-IP limiter
app.use("/api/v1/webhooks", require("./routes/webhook.routes.js"));

// Project chat polls frequently: per-user limits instead of the per-IP one
const projectChatRoutes = require("./routes/projectChat.routes.js");
app.use("/api/v1/projects/:id/messages", projectChatRoutes);
app.use("/api/v1/chat/unread", projectChatRoutes.unreadRouter);

const { generalApiLimiter } = require("./middleware/rateLimiter");
app.use("/api/v1", generalApiLimiter); // General rate limit: 300 req/15min per IP

// Routes
app.use("/api/users", userRoutes);
app.use("/api/v1/brds", brdRoutes);
app.use("/api/v1", checklistRoutes);
app.use("/api/v1", issueRoutes);
app.use("/api/v1", signoffRoutes);
app.use("/api/v1/audit-logs", auditLogRoutes);
app.use("/api/v1/stats", statsRoutes);
app.use("/api/v1/notifications", notificationRoutes);
app.use("/api/v1/messages", require("./routes/message.routes.js"));
app.use("/api/v1/projects", projectRoutes);
app.use("/api/v1", checklistGroupRoutes);

// Root Health / DB Connection Test
app.get("/", async (req, res) => {
  try {
    const result = await pool.query("select current_database()");
    return success(res, {
      message: `Connected to database: ${result.rows[0].current_database}`,
      data: { database: result.rows[0].current_database },
    });
  } catch (error) {
    logger.error("Database health check failed", { error: error.message });
    return res.status(503).json({
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "Database connection failed",
      },
    });
  }
});

// Health endpoint with Postgres and Redis status
app.get("/api/v1/health", async (req, res) => {
  const health = {
    status: "healthy",
    timestamp: new Date().toISOString(),
    services: {},
  };

  // Check Database (Postgres)
  try {
    const start = Date.now();
    await pool.query("SELECT 1");
    health.services.database = {
      status: "healthy",
      message: "Database connected and operational",
      latency: Date.now() - start,
    };
  } catch (error) {
    health.status = "degraded";
    health.services.database = {
      status: "error",
      message: error.message,
    };
  }

  // Check Redis Cache
  const redisHealth = await redisService.healthCheck();
  health.services.redis = {
    status: redisHealth.status === "connected" ? "healthy" : 
            redisHealth.status === "error" ? "error" : "disconnected",
    message: redisHealth.status === "connected" ? "Cache service active" :
             redisHealth.message || "Cache not available",
  };
  
  if (redisHealth.status === "disconnected" || redisHealth.status === "error") {
    health.status = "degraded";
  }

  // Check Firebase Authentication
  try {
    const admin = require("firebase-admin");
    if (admin.apps.length > 0) {
      health.services.auth = {
        status: "healthy",
        message: "Authentication service active",
      };
    } else {
      health.services.auth = {
        status: "disconnected",
        message: "Firebase not initialized",
      };
    }
  } catch (error) {
    health.services.auth = {
      status: "error",
      message: error.message,
    };
  }

  // Check Gemini AI
  const geminiApiKey = process.env.GEMINI_API_KEY;
  if (geminiApiKey && geminiApiKey.trim()) {
    health.services.ai = {
      status: "healthy",
      message: "AI service ready for checklist generation",
    };
  } else {
    health.services.ai = {
      status: "disconnected",
      message: "API key not configured",
    };
  }

  // Check Jira Integration
  const jiraBaseUrl = process.env.JIRA_BASE_URL;
  const jiraEmail = process.env.JIRA_EMAIL;
  const jiraToken = process.env.JIRA_API_TOKEN;
  
  if (jiraBaseUrl && jiraEmail && jiraToken) {
    health.services.jira = {
      status: "healthy",
      message: "Issue tracking integration configured",
    };
  } else {
    health.services.jira = {
      status: "disconnected",
      message: "Jira credentials not configured (optional)",
    };
  }

  // Check Brevo Email Service
  const brevoApiKey = process.env.BREVO_API_KEY;
  const brevoSender = process.env.BREVO_SENDER_EMAIL;
  
  if (brevoApiKey && brevoSender) {
    // Ask Brevo whether it accepts the key (cached for a few minutes).
    // Email is optional, so a failure here doesn't change the overall status.
    const check = await require("./config/brevo").checkConnection();
    health.services.brevo = check.ok
      ? { status: "healthy", message: "Email notifications enabled" }
      : { status: "error", message: `Brevo rejected the request: ${check.message}` };
  } else {
    health.services.brevo = {
      status: "disconnected",
      message: "Email service not configured (optional)",
    };
  }

  const statusCode = health.status === "healthy" ? 200 : 503;
  return res.status(statusCode).json(health);
});

// Error handling middleware
app.use(notFoundHandler);
app.use(errorHandler);



module.exports = app;
