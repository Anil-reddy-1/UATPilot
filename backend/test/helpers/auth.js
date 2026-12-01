/**
 * Auth + external-service mocks for integration tests.
 * Call mockAuth() at the top of a test file BEFORE requiring src/app.
 * Tokens look like `tok-<firebaseUid>`; use bearer(user) to build the header.
 */
function mockAuth() {
  jest.mock('../../src/config/firebase', () => {
    const verifyIdToken = async (token) => {
      if (typeof token !== 'string' || !token.startsWith('tok-')) throw new Error('Invalid token');
      const uid = token.slice(4);
      return { uid, email: `${uid}@test.local` };
    };
    return {
      getAuth: () => ({ verifyIdToken }),
      initializeFirebase: () => null,
    };
  });

  jest.mock('../../src/services/redisService', () => {
    const actual = jest.requireActual('../../src/services/redisService');
    const stub = {};
    for (const key of Object.keys(actual)) {
      stub[key] = typeof actual[key] === 'function' ? async () => null : actual[key];
    }
    stub.isRedisAvailable = () => false;
    return stub;
  });

  jest.mock('../../src/services/emailService', () => ({
    sendTemplatedEmail: async () => ({ success: true, mocked: true }),
  }));
}

function bearer(user) {
  return `Bearer tok-${user.firebase_uid}`;
}

module.exports = { mockAuth, bearer };
