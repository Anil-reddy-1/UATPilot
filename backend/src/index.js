const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const pool = require("./config/db.js");
const redisService = require("./services/redisService");
const reminderService = require("./services/reminderService");
const issueMonitorService = require("./services/issueMonitorService");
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
const logger = require("./utils/logger");

dotenv.config();

const app = express();
const port = process.env.PORT || 4001;

// Middleware
app.use(express.json());
app.use(cors());

const requestLogger = require("./middleware/requestLogger");
app.use(requestLogger);

// Rate limiting middleware - applied to all API routes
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
    health.services.brevo = {
      status: "healthy",
      message: "Email notifications enabled",
    };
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

process.on("SIGINT", async () => {
  logger.info("Received SIGINT, gracefully shutting down");
  reminderService.stopReminderWorker();
  issueMonitorService.stopIssueMonitor();
  await redisService.disconnectRedis();
  await pool.end();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  logger.info("Received SIGTERM, gracefully shutting down");
  reminderService.stopReminderWorker();
  issueMonitorService.stopIssueMonitor();
  await redisService.disconnectRedis();
  await pool.end();
  process.exit(0);
});


// Server running
app.listen(port, async () => {
  logger.info(`Server starting on port ${port}`);
  console.log("Server running on port " + port);
  
  // Initialize Redis with retry logic
  try {
    await redisService.initializeRedis();
    logger.info("Redis initialized successfully");
  } catch (error) {
    logger.warn("Redis initialization failed - app will run without cache", { error: error.message });
  }

  // Start reminder worker (FR-005)
  try {
    reminderService.startReminderWorker();
    logger.info("Reminder worker started successfully");
  } catch (error) {
    logger.error("Reminder worker failed to start", { error: error.message });
  }

  // Start issue monitor worker (FR-008)
  try {
    issueMonitorService.startIssueMonitor();
    logger.info("Issue monitor started successfully");
  } catch (error) {
    logger.error("Issue monitor failed to start", { error: error.message });
  }
});

module.exports = app;
