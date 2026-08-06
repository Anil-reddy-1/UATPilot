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
const checklistRoutes = require("./routes/checklist.routes.js");
const issueRoutes = require("./routes/issue.routes.js");
const signoffRoutes = require("./routes/signoff.routes.js");
const auditLogRoutes = require("./routes/auditLog.routes.js");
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

  // Check Postgres
  try {
    const start = Date.now();
    await pool.query("SELECT 1");
    health.services.postgres = {
      status: "healthy",
      latency: Date.now() - start,
    };
  } catch (error) {
    health.status = "degraded";
    health.services.postgres = {
      status: "error",
      error: error.message,
    };
  }

  // Check Redis
  const redisHealth = await redisService.healthCheck();
  health.services.redis = redisHealth;
  
  if (redisHealth.status === "disconnected" || redisHealth.status === "error") {
    health.status = "degraded";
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
