const app = require("./app");
const redisService = require("./services/redisService");
const reminderService = require("./services/reminderService");
const issueMonitorService = require("./services/issueMonitorService");
const logger = require("./utils/logger");
const pool = require("./config/db");

async function shutdown(signal) {
  logger.info(`Received ${signal}, gracefully shutting down`);
  reminderService.stopReminderWorker();
  issueMonitorService.stopIssueMonitor();
  await redisService.disconnectRedis();
  await pool.end();
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

const port = process.env.PORT || 4001;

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

  // Flush coalesced "item updated" emails whose 5-minute window has closed
  setInterval(() => {
    require("./services/itemUpdateNotifier").flushDue().catch((error) =>
      logger.error("Item update flush failed", { error: error.message })
    );
  }, 60 * 1000);

  // Start issue monitor worker (FR-008)
  try {
    issueMonitorService.startIssueMonitor();
    logger.info("Issue monitor started successfully");
  } catch (error) {
    logger.error("Issue monitor failed to start", { error: error.message });
  }
});

