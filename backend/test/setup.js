/**
 * Jest Global Setup
 * Runs before all test files
 */

// Set test environment variables
process.env.NODE_ENV = 'test';
// Never touch the real Cloudinary account from tests (dotenv won't override these)
process.env.CLOUDINARY_CLOUD_NAME = '';
process.env.CLOUDINARY_API_KEY = '';
process.env.CLOUDINARY_API_SECRET = '';
// Never send real email from tests either (dotenv won't override these)
process.env.BREVO_API_KEY = '';
process.env.BREVO_SENDER_EMAIL = '';
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.LOG_LEVEL = 'error'; // Reduce log noise during tests
process.env.GEMINI_API_KEY = 'test-api-key';
process.env.GEMINI_MODEL = 'gemini-test-model';

// Global test timeout
jest.setTimeout(10000);

// Suppress console output during tests (optional)
// global.console = {
//   ...console,
//   log: jest.fn(),
//   debug: jest.fn(),
//   info: jest.fn(),
//   warn: jest.fn(),
//   error: jest.fn(),
// };
