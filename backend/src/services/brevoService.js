/**
 * Brevo Email Service Module
 * Handles sending reminder emails via Brevo API (formerly Sendinblue)
 * Part of FR-005: Reminder Engine
 * 
 * Documentation: https://developers.brevo.com/docs/send-a-transactional-email
 */

const axios = require('axios');
const config = require('../config/env');
const logger = require('../utils/logger');

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

/**
 * Generate HTML email template for checklist item reminder
 * Branded template with item details and action link
 * 
 * @param {Object} reminderData - Reminder information
 * @param {string} reminderData.itemDescription - Checklist item description
 * @param {string} reminderData.releaseName - Release name
 * @param {Date} reminderData.dueAt - Due date
 * @param {string} reminderData.checklistUrl - Link to checklist
 * @returns {string} HTML email content
 */
function generateReminderEmailTemplate(reminderData) {
  const { itemDescription, releaseName, dueAt, checklistUrl } = reminderData;
  
  const dueDateFormatted = new Date(dueAt).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>UAT Checklist Reminder</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f4f4;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td style="padding: 40px 20px;">
        <table role="presentation" style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
          <!-- Header -->
          <tr>
            <td style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 8px 8px 0 0;">
              <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 600;">UAT Pilot</h1>
              <p style="margin: 8px 0 0 0; color: #e0e7ff; font-size: 14px;">Checklist Reminder</p>
            </td>
          </tr>
          
          <!-- Content -->
          <tr>
            <td style="padding: 40px 30px;">
              <h2 style="margin: 0 0 16px 0; color: #1f2937; font-size: 20px; font-weight: 600;">Upcoming Deadline</h2>
              <p style="margin: 0 0 24px 0; color: #4b5563; font-size: 16px; line-height: 1.5;">
                You have a UAT checklist item that requires your attention:
              </p>
              
              <!-- Item Card -->
              <div style="background-color: #f9fafb; border-left: 4px solid #667eea; padding: 20px; margin: 0 0 24px 0; border-radius: 4px;">
                <p style="margin: 0 0 8px 0; color: #6b7280; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600;">Release</p>
                <p style="margin: 0 0 16px 0; color: #1f2937; font-size: 16px; font-weight: 600;">${releaseName}</p>
                
                <p style="margin: 0 0 8px 0; color: #6b7280; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600;">Task</p>
                <p style="margin: 0 0 16px 0; color: #374151; font-size: 14px; line-height: 1.6;">${itemDescription}</p>
                
                <p style="margin: 0 0 8px 0; color: #6b7280; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600;">Due Date</p>
                <p style="margin: 0; color: #dc2626; font-size: 14px; font-weight: 600;">⏰ ${dueDateFormatted}</p>
              </div>
              
              <!-- Call to Action -->
              <div style="text-align: center; margin: 32px 0;">
                <a href="${checklistUrl}" style="display: inline-block; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 6px; font-weight: 600; font-size: 16px;">View Checklist</a>
              </div>
              
              <p style="margin: 24px 0 0 0; color: #6b7280; font-size: 14px; line-height: 1.6;">
                Please complete this item before the due date. If you need assistance or have any questions, contact your Project Manager.
              </p>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td style="background-color: #f9fafb; padding: 24px 30px; text-align: center; border-radius: 0 0 8px 8px; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0 0 8px 0; color: #6b7280; font-size: 12px;">
                This is an automated reminder from UAT Pilot
              </p>
              <p style="margin: 0; color: #9ca3af; font-size: 12px;">
                You are receiving this because you are assigned to this UAT checklist item
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Send a reminder email via Brevo API
 * 
 * @param {Object} emailData - Email parameters
 * @param {string} emailData.to - Recipient email address
 * @param {string} emailData.toName - Recipient name
 * @param {string} emailData.itemDescription - Checklist item description
 * @param {string} emailData.releaseName - Release name
 * @param {Date} emailData.dueAt - Due date
 * @param {string} emailData.checklistUrl - Link to checklist
 * @returns {Promise<Object>} API response with messageId
 * @throws {Error} If API call fails
 */
async function sendReminderEmail(emailData) {
  const { to, toName, itemDescription, releaseName, dueAt, checklistUrl } = emailData;

  // Validate required config
  if (!config.brevo.apiKey) {
    throw new Error('BREVO_API_KEY is not configured');
  }

  // Generate HTML content
  const htmlContent = generateReminderEmailTemplate({
    itemDescription,
    releaseName,
    dueAt,
    checklistUrl,
  });

  // Prepare API payload
  const payload = {
    sender: {
      name: config.brevo.senderName,
      email: config.brevo.senderEmail,
    },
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
    logger.debug('Sending reminder email via Brevo', {
      to,
      releaseName,
      dueAt: new Date(dueAt).toISOString(),
    });

    const response = await axios.post(BREVO_API_URL, payload, {
      headers: {
        'api-key': config.brevo.apiKey,
        'Content-Type': 'application/json',
      },
      timeout: 10000, // 10 second timeout
    });

    logger.info('Reminder email sent successfully', {
      to,
      messageId: response.data.messageId,
      releaseName,
    });

    return {
      success: true,
      messageId: response.data.messageId,
    };
  } catch (error) {
    // Log error but don't crash the worker
    const errorMessage = error.response?.data?.message || error.message;
    const statusCode = error.response?.status;

    logger.error('Failed to send reminder email via Brevo', {
      to,
      error: errorMessage,
      statusCode,
      releaseName,
    });

    throw new Error(`Brevo API error: ${errorMessage}`);
  }
}

/**
 * Verify Brevo API key is valid
 * Used for health checks and initialization
 * 
 * @returns {Promise<boolean>} True if API key is valid
 */
async function verifyBrevoConnection() {
  if (!config.brevo.apiKey) {
    logger.warn('Brevo API key not configured');
    return false;
  }

  try {
    // Use account endpoint to verify API key
    const response = await axios.get('https://api.brevo.com/v3/account', {
      headers: {
        'api-key': config.brevo.apiKey,
      },
      timeout: 5000,
    });

    logger.info('Brevo connection verified', {
      email: response.data.email,
      plan: response.data.plan?.type,
    });

    return true;
  } catch (error) {
    logger.error('Brevo connection verification failed', {
      error: error.response?.data?.message || error.message,
    });
    return false;
  }
}

module.exports = {
  sendReminderEmail,
  verifyBrevoConnection,
  generateReminderEmailTemplate,
};
