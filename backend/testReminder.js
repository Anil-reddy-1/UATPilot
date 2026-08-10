/**
 * Test script to send a reminder email via Brevo
 * Usage: node testReminder.js
 */

require('dotenv').config();
const brevoService = require('./src/services/brevoService');
const logger = require('./src/utils/logger');

async function sendTestReminder() {
  console.log('\n🔔 UATPilot Reminder Email Test\n');
  console.log('=================================\n');

  // Check if Brevo is configured
  if (!process.env.BREVO_API_KEY) {
    console.error('❌ ERROR: BREVO_API_KEY not found in .env file');
    console.log('\nPlease configure the following in your .env file:');
    console.log('  BREVO_API_KEY=your_api_key');
    console.log('  BREVO_SENDER_EMAIL=noreply@uatpilot.com');
    console.log('  BREVO_SENDER_NAME=UAT Pilot\n');
    process.exit(1);
  }

  console.log('✓ Brevo API Key found');
  console.log(`✓ Sender: ${process.env.BREVO_SENDER_NAME} <${process.env.BREVO_SENDER_EMAIL}>\n`);

  // Verify Brevo connection
  console.log('🔍 Verifying Brevo connection...');
  try {
    const isConnected = await brevoService.verifyBrevoConnection();
    if (!isConnected) {
      console.error('❌ Failed to verify Brevo connection');
      console.log('Please check your BREVO_API_KEY is valid\n');
      process.exit(1);
    }
    console.log('✓ Brevo connection verified\n');
  } catch (error) {
    console.error('❌ Error verifying Brevo:', error.message);
    process.exit(1);
  }

  // Prepare test email data
  const testEmailData = {
    to: 'anilreddy5251@gmail.com',
    toName: 'Anil Reddy',
    itemDescription: 'Verify the user login flow works correctly with valid credentials and displays appropriate error messages for invalid credentials.',
    releaseName: 'Sprint 1 - User Authentication Module',
    dueAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000), // 2 days from now
    checklistUrl: 'http://localhost:5173/dashboard/business-user',
  };

  console.log('📧 Sending test reminder email to: anilreddy5251@gmail.com');
  console.log(`   Release: ${testEmailData.releaseName}`);
  console.log(`   Task: ${testEmailData.itemDescription.substring(0, 60)}...`);
  console.log(`   Due: ${testEmailData.dueAt.toLocaleDateString('en-US', { 
    weekday: 'long', 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })}\n`);

  try {
    const result = await brevoService.sendReminderEmail(testEmailData);
    
    console.log('✅ SUCCESS! Test reminder email sent successfully!');
    console.log(`   Message ID: ${result.messageId}`);
    console.log('\n📬 Check your inbox at: anilreddy5251@gmail.com');
    console.log('   (Email should arrive within 1-2 minutes)');
    console.log('   Don\'t forget to check your spam folder if you don\'t see it!\n');
    
    process.exit(0);
  } catch (error) {
    console.error('\n❌ ERROR: Failed to send test reminder email');
    console.error(`   ${error.message}\n`);
    
    if (error.message.includes('Invalid API key')) {
      console.log('💡 TIP: Your BREVO_API_KEY might be invalid or expired.');
      console.log('   Generate a new key at: https://app.brevo.com/settings/keys/api\n');
    } else if (error.message.includes('sender')) {
      console.log('💡 TIP: Your sender email might not be verified in Brevo.');
      console.log('   Verify your sender at: https://app.brevo.com/settings/senders\n');
    }
    
    process.exit(1);
  }
}

// Run the test
sendTestReminder().catch((error) => {
  console.error('\n💥 Unexpected error:', error);
  process.exit(1);
});
