const assert = require('assert');
const {
  extractBearerToken,
  formatReqUser,
  requireRole,
  requireEmailVerified,
  requireSelfOrAdmin,
} = require('../src/middleware/auth');

console.log('--- Running Auth Middleware Edge Case Unit Tests ---');

// 1. extractBearerToken edge cases
assert.strictEqual(extractBearerToken({ headers: {} }), null, 'Missing header should return null');
assert.strictEqual(extractBearerToken({ headers: { authorization: 'Basic 12345' } }), null, 'Non-bearer scheme should return null');
assert.strictEqual(extractBearerToken({ headers: { authorization: 'Bearer' } }), null, 'Empty token after Bearer should return null');
assert.strictEqual(extractBearerToken({ headers: { authorization: 'Bearer    ' } }), null, 'Whitespace token should return null');
assert.strictEqual(extractBearerToken({ headers: { authorization: 'Bearer token123' } }), 'token123', 'Valid Bearer token should be extracted');
assert.strictEqual(extractBearerToken({ headers: { authorization: 'bearer token456' } }), 'token456', 'Case-insensitive bearer prefix should work');
assert.strictEqual(extractBearerToken({ headers: { authorization: ['Bearer token789', 'Bearer other'] } }), 'token789', 'Array header should extract first item');

console.log('✓ extractBearerToken tests passed');

// 2. formatReqUser edge cases
const mockToken = {
  uid: 'user_123',
  email: 'test@uatpilot.app',
  email_verified: true,
  name: 'John Doe',
  picture: 'https://example.com/photo.jpg',
  role: 'pm_ba',
  auth_time: 1700000000,
  iat: 1700000000,
  exp: 1700003600,
};

const user = formatReqUser(mockToken);
assert.strictEqual(user.uid, 'user_123');
assert.strictEqual(user.email, 'test@uatpilot.app');
assert.strictEqual(user.emailVerified, true);
assert.strictEqual(user.role, 'pm_ba');
assert.strictEqual(user.name, 'John Doe');

// Test default role fallback when no role in token
const noRoleToken = { uid: 'u2', email: 'test@test.com', email_verified: false, iat: 0, exp: 0 };
const noRoleUser = formatReqUser(noRoleToken);
assert.strictEqual(noRoleUser.role, 'business_user', 'Default role should be business_user');

console.log('✓ formatReqUser tests passed');

// 3. requireRole middleware edge cases
const adminOnlyGuard = requireRole('admin');
const businessUserPmBaGuard = requireRole('business_user', 'pm_ba');
const allRolesGuard = requireRole('business_user', 'pm_ba', 'business_owner', 'admin');

let nextCalled = false;
let nextErr = null;
const mockNext = (err) => {
  nextCalled = true;
  nextErr = err || null;
};

// Test unauthenticated user
adminOnlyGuard({}, {}, mockNext);
assert.strictEqual(nextCalled, true);
assert.strictEqual(nextErr.statusCode, 401);

// Test forbidden role
nextCalled = false;
nextErr = null;
adminOnlyGuard({ user: { uid: 'u1', role: 'business_user' } }, {}, mockNext);
assert.strictEqual(nextCalled, true);
assert.strictEqual(nextErr.statusCode, 403);
assert.strictEqual(nextErr.code, 'INSUFFICIENT_PERMISSIONS');

// Test allowed role
nextCalled = false;
nextErr = null;
adminOnlyGuard({ user: { uid: 'u1', role: 'ADMIN' } }, {}, mockNext);
assert.strictEqual(nextCalled, true);
assert.strictEqual(nextErr, null);

// Test multi-role guard with pm_ba
nextCalled = false;
nextErr = null;
businessUserPmBaGuard({ user: { uid: 'u1', role: 'pm_ba' } }, {}, mockNext);
assert.strictEqual(nextCalled, true);
assert.strictEqual(nextErr, null);

// Test multi-role guard with business_user
nextCalled = false;
nextErr = null;
businessUserPmBaGuard({ user: { uid: 'u1', role: 'business_user' } }, {}, mockNext);
assert.strictEqual(nextCalled, true);
assert.strictEqual(nextErr, null);

// Test business_owner is rejected by businessUserPmBaGuard
nextCalled = false;
nextErr = null;
businessUserPmBaGuard({ user: { uid: 'u1', role: 'business_owner' } }, {}, mockNext);
assert.strictEqual(nextCalled, true);
assert.strictEqual(nextErr.statusCode, 403);

// Test all 4 roles pass allRolesGuard
for (const role of ['business_user', 'pm_ba', 'business_owner', 'admin']) {
  nextCalled = false;
  nextErr = null;
  allRolesGuard({ user: { uid: 'u1', role } }, {}, mockNext);
  assert.strictEqual(nextCalled, true, `allRolesGuard should call next for ${role}`);
  assert.strictEqual(nextErr, null, `allRolesGuard should not error for ${role}`);
}

console.log('✓ requireRole tests passed');

// 4. requireEmailVerified edge cases
nextCalled = false;
nextErr = null;
requireEmailVerified({ user: { uid: 'u1', emailVerified: false } }, {}, mockNext);
assert.strictEqual(nextCalled, true);
assert.strictEqual(nextErr.statusCode, 403);
assert.strictEqual(nextErr.code, 'EMAIL_NOT_VERIFIED');

nextCalled = false;
nextErr = null;
requireEmailVerified({ user: { uid: 'u1', emailVerified: true } }, {}, mockNext);
assert.strictEqual(nextCalled, true);
assert.strictEqual(nextErr, null);

console.log('✓ requireEmailVerified tests passed');

// 5. requireSelfOrAdmin edge cases
const selfOrAdminGuard = requireSelfOrAdmin('userId');

// Accessing another user's resource as business_user -> Forbidden 403
nextCalled = false;
nextErr = null;
selfOrAdminGuard({ params: { userId: 'user_456' }, user: { uid: 'user_123', role: 'business_user' } }, {}, mockNext);
assert.strictEqual(nextCalled, true);
assert.strictEqual(nextErr.statusCode, 403);

// Accessing own resource -> Allowed
nextCalled = false;
nextErr = null;
selfOrAdminGuard({ params: { userId: 'user_123' }, user: { uid: 'user_123', role: 'business_user' } }, {}, mockNext);
assert.strictEqual(nextCalled, true);
assert.strictEqual(nextErr, null);

// Accessing own resource by Postgres ID -> Allowed
nextCalled = false;
nextErr = null;
selfOrAdminGuard({ params: { userId: 'pg-uuid-123' }, user: { uid: 'user_123', id: 'pg-uuid-123', role: 'business_user' } }, {}, mockNext);
assert.strictEqual(nextCalled, true);
assert.strictEqual(nextErr, null);

// Accessing another user's resource as admin -> Allowed
nextCalled = false;
nextErr = null;
selfOrAdminGuard({ params: { userId: 'user_456' }, user: { uid: 'admin_001', role: 'admin' } }, {}, mockNext);
assert.strictEqual(nextCalled, true);
assert.strictEqual(nextErr, null);

console.log('✓ requireSelfOrAdmin tests passed');
console.log('ALL AUTH TESTS PASSED SUCCESSFULLY!');
