/**
 * Brevo Email Service Module (Backwards-compatible wrapper)
 * Delegates to config/brevo.js, emailTemplateService.js, and emailService.js.
 */

const brevoConfig = require('../config/brevo');
const config = require('../config/env');
const emailTemplateService = require('./emailTemplateService');
const logger = require('../utils/logger');

/**
 * Generate HTML email template for checklist item reminder.
 * Maintained for backwards compatibility.
 */
function generateReminderEmailTemplate(reminderData) {
  const { itemDescription, releaseName, dueAt, checklistUrl, toName, pendingCount = 1 } = reminderData;
  const built = emailTemplateService.buildEmail(
    emailTemplateService.EMAIL_TYPES.DEADLINE_REMINDER,
    {
      recipientName: toName || 'Team Member',
      projectName: releaseName,
      checklistName: releaseName,
      pendingCount,
      dueAt,
      checklistUrl,
      itemDescription,
    }
  );
  return built.htmlContent;
}

/**
 * Send a reminder email via Brevo API.
 * Maintained for backwards compatibility (e.g., testReminder.js).
 */
async function sendReminderEmail(emailData) {
  const { to, toName, itemDescription, releaseName, dueAt, checklistUrl } = emailData;

  if (!config.brevo.apiKey && !process.env.BREVO_API_KEY) {
    throw new Error('BREVO_API_KEY is not configured');
  }

  const htmlContent = generateReminderEmailTemplate({
    itemDescription,
    releaseName,
    dueAt,
    checklistUrl,
    toName,
  });

  const payload = {
    sender: brevoConfig.getSender(),
    to: [
      {
        email: to,
        name: toName || to,
      },
    ],
    subject: `Reminder: UAT Task Due Soon - ${releaseName}`,
    htmlContent,
  };

  try {
    const result = await brevoConfig.sendTransactionalEmail(payload);
    logger.info('Reminder email sent successfully', {
      to,
      messageId: result.messageId,
      releaseName,
    });
    return {
      success: true,
      messageId: result.messageId,
    };
  } catch (error) {
    const errorMessage = error.response?.data?.message || error.message;
    logger.error('Failed to send reminder email via Brevo', {
      to,
      error: errorMessage,
      statusCode: error.response?.status,
      releaseName,
    });
    throw new Error(`Brevo API error: ${errorMessage}`);
  }
}

async function verifyBrevoConnection() {
  return brevoConfig.verifyConnection();
}

module.exports = {
  sendReminderEmail,
  verifyBrevoConnection,
  generateReminderEmailTemplate,
};
