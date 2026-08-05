const logger = require("../utils/logger");

/**
 * Express middleware to log incoming requests and their responses.
 */
const requestLogger = (req, res, next) => {
  const start = Date.now();

  // Hook into the finish event of the response
  res.on("finish", () => {
    const duration = Date.now() - start;
    const message = `${req.method} ${req.originalUrl} - Status: ${res.statusCode} [${duration}ms]`;

    // Log with appropriate level based on status code
    if (res.statusCode >= 500) {
      logger.error(message);
    } else if (res.statusCode >= 400) {
      logger.warn(message);
    } else {
      logger.info(message);
    }
  });

  next();
};

module.exports = requestLogger;
