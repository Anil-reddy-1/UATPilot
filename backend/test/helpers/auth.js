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

    // In-memory stand-in for the item-update coalescing helpers, so the
    // debounce window can be exercised without a Redis server.
    const pending = new Map();
    const key = (itemId, assigneeId) => `${itemId}:${assigneeId}`;
    stub.getItemUpdatePending = async (itemId, assigneeId) => {
      const e = pending.get(key(itemId, assigneeId));
      return e ? e.payload : null;
    };
    stub.setItemUpdatePending = async (itemId, assigneeId, payload, windowSec = 300) => {
      const k = key(itemId, assigneeId);
      const existing = pending.get(k);
      const dueAt = existing ? existing.dueAt : Date.now() + windowSec * 1000;
      pending.set(k, { itemId, assigneeId, payload, dueAt });
      return true;
    };
    stub.popDueItemUpdates = async (nowMs = Date.now()) => {
      const due = [];
      for (const [k, e] of pending) {
        if (e.dueAt <= nowMs) {
          due.push({ itemId: e.itemId, assigneeId: e.assigneeId, payload: e.payload });
          pending.delete(k);
        }
      }
      return due;
    };
    stub.__resetPending = () => pending.clear();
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
