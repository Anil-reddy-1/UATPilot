const dotenv = require("dotenv");
dotenv.config();

const env = process.env.NODE_ENV || "development";

const config = {
  env,
  PORT: process.env.PORT || 4000,
  clientUrl: process.env.CLIENT_URL || process.env.FRONTEND_URL || "http://localhost:5173",
  isDevelopment: () => env === "development",
  isProduction: () => env === "production",
  isTest: () => env === "test",
  db: {
    DB_USER_NAME: process.env.DB_USER_NAME,
    DB_HOST: process.env.DB_HOST,
    DATABASE_NAME: process.env.DATABASE_NAME,
    DB_PORT: process.env.DB_PORT,
    DB_PASS: process.env.DB_PASS,
  },
  redis: {
    REDIS_URI: process.env.REDIS_URI,
  },
  firebase: {
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY
      ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n")
      : undefined,
    databaseURL: process.env.FIREBASE_DATABASE_URL,
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
    serviceAccountJson: process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL || "gemini-2.0-flash-exp",
  },
  brevo: {
    apiKey: process.env.BREVO_API_KEY,
    senderEmail: process.env.BREVO_SENDER_EMAIL || 'noreply@uatpilot.com',
    senderName: process.env.BREVO_SENDER_NAME || 'UAT Pilot',
    maxRetries: process.env.BREVO_MAX_RETRIES
      ? parseInt(process.env.BREVO_MAX_RETRIES, 10)
      : 3,
    retryBaseDelayMs: process.env.BREVO_RETRY_BASE_DELAY_MS
      ? parseInt(process.env.BREVO_RETRY_BASE_DELAY_MS, 10)
      : 1000,
    templates: {
      uatAssignment: process.env.BREVO_TEMPLATE_UAT_ASSIGNMENT || null,
      assignmentConfirmation: process.env.BREVO_TEMPLATE_ASSIGNMENT_CONFIRMATION || null,
      deadlineReminder: process.env.BREVO_TEMPLATE_DEADLINE_REMINDER || null,
      urgentEscalation: process.env.BREVO_TEMPLATE_URGENT_ESCALATION || null,
      issueReported: process.env.BREVO_TEMPLATE_ISSUE_REPORTED || null,
      jiraCreated: process.env.BREVO_TEMPLATE_JIRA_CREATED || null,
      retesting: process.env.BREVO_TEMPLATE_RETESTING || null,
      signoffReady: process.env.BREVO_TEMPLATE_SIGNOFF_READY || null,
      signoffDecision: process.env.BREVO_TEMPLATE_SIGNOFF_DECISION || null,
      signoffCancelled: process.env.BREVO_TEMPLATE_SIGNOFF_CANCELLED || null,
      checklistItemUpdated: process.env.BREVO_TEMPLATE_CHECKLIST_ITEM_UPDATED || null,
    },
  },
  jira: {
    baseUrl: process.env.JIRA_BASE_URL,
    projectKey: process.env.JIRA_PROJECT_KEY,
    uatLabel: process.env.JIRA_UAT_LABEL || 'uat-origin',
    apiEmail: process.env.JIRA_EMAIL,
    apiToken: process.env.JIRA_API_TOKEN,
    webhookSecret: process.env.JIRA_WEBHOOK_SECRET || "",
    pollIntervalMs: process.env.JIRA_POLL_INTERVAL_MS 
      ? parseInt(process.env.JIRA_POLL_INTERVAL_MS, 10) 
      : 6 * 60 * 60 * 1000, // Default: 6 hours (safety net; webhooks deliver changes live)
  },
};

module.exports = config;
