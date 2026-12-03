/**
 * Unit tests for user name collection on sync and profile editing.
 */
jest.mock('../../src/models/userModel', () => ({
  findUserByFirebaseUid: jest.fn(),
  findUserById: jest.fn(),
  upsertFirebaseUser: jest.fn(),
  updateUser: jest.fn(),
}));
jest.mock('../../src/models/auditLogModel', () => ({
  createAuditLog: jest.fn(),
}));
jest.mock('../../src/services/redisService', () => ({
  getSession: jest.fn(),
  cacheSession: jest.fn(),
  invalidateSessionsByUserId: jest.fn(),
}));
jest.mock('../../src/config/firebase', () => ({
  getAuth: jest.fn(),
}));
jest.mock('../../src/utils/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
}));

const userModel = require('../../src/models/userModel');
const auditLogModel = require('../../src/models/auditLogModel');
const redisService = require('../../src/services/redisService');
const firebaseConfig = require('../../src/config/firebase');
const userService = require('../../src/services/userService');
const { validateSyncUser, validateUpdateMe } = require('../../src/middleware/userValidation');

beforeEach(() => {
  jest.clearAllMocks();
  auditLogModel.createAuditLog.mockResolvedValue({});
  redisService.invalidateSessionsByUserId.mockResolvedValue(1);
});

describe('getOrCreateFirebaseUser (name provisioning)', () => {
  test('stores null instead of a shared default name when no name is available', async () => {
    userModel.findUserByFirebaseUid.mockResolvedValue(null);
    userModel.upsertFirebaseUser.mockResolvedValue({
      id: 'u1',
      firebaseUid: 'fb-1',
      email: 'alice@acme.test',
      displayName: null,
      role: 'business_user',
    });

    const user = await userService.getOrCreateFirebaseUser({
      uid: 'fb-1',
      email: 'alice@acme.test',
      name: null,
      role: 'business_user',
    });

    expect(userModel.upsertFirebaseUser).toHaveBeenCalledWith({
      firebaseUid: 'fb-1',
      email: 'alice@acme.test',
      displayName: null,
      role: 'business_user',
    });
    expect(user.displayName).toBeNull();
  });

  test('uses displayName from sync payload when creating a user', async () => {
    userModel.findUserByFirebaseUid.mockResolvedValue(null);
    userModel.upsertFirebaseUser.mockResolvedValue({
      id: 'u1',
      firebaseUid: 'fb-1',
      email: 'alice@acme.test',
      displayName: 'Alice Smith',
      role: 'business_user',
    });

    const user = await userService.getOrCreateFirebaseUser(
      { uid: 'fb-1', email: 'alice@acme.test', name: null, role: 'business_user' },
      { displayName: '  Alice Smith  ' }
    );

    expect(userModel.upsertFirebaseUser).toHaveBeenCalledWith({
      firebaseUid: 'fb-1',
      email: 'alice@acme.test',
      displayName: 'Alice Smith',
      role: 'business_user',
    });
    expect(user.displayName).toBe('Alice Smith');
  });

  test('fills displayName when existing user has null or legacy placeholder name', async () => {
    for (const legacy of [null, 'User', 'UATPilot User']) {
      jest.clearAllMocks();
      userModel.findUserByFirebaseUid.mockResolvedValue({
        id: 'u1',
        firebaseUid: 'fb-1',
        email: 'alice@acme.test',
        displayName: legacy,
        role: 'business_user',
      });
      userModel.updateUser.mockResolvedValue({
        id: 'u1',
        firebaseUid: 'fb-1',
        email: 'alice@acme.test',
        displayName: 'Alice Smith',
        role: 'business_user',
      });

      const user = await userService.getOrCreateFirebaseUser(
        { uid: 'fb-1', email: 'alice@acme.test', name: null, role: 'business_user' },
        { displayName: 'Alice Smith' }
      );

      expect(userModel.updateUser).toHaveBeenCalledWith('u1', { displayName: 'Alice Smith' });
      expect(redisService.invalidateSessionsByUserId).toHaveBeenCalledWith('u1');
      expect(user.displayName).toBe('Alice Smith');
    }
  });

  test('does not overwrite an existing real displayName during sync', async () => {
    userModel.findUserByFirebaseUid.mockResolvedValue({
      id: 'u1',
      firebaseUid: 'fb-1',
      email: 'alice@acme.test',
      displayName: 'Alice Original',
      role: 'business_user',
    });

    const user = await userService.getOrCreateFirebaseUser(
      { uid: 'fb-1', email: 'alice@acme.test', name: null, role: 'business_user' },
      { displayName: 'Someone Else' }
    );

    expect(userModel.updateUser).not.toHaveBeenCalled();
    expect(user.displayName).toBe('Alice Original');
  });
});

describe('updateUserProfile (self profile editing)', () => {
  test('allows user to update own displayName by Postgres ID, invalidates cache, and syncs Firebase', async () => {
    const mockFbUpdateUser = jest.fn().mockResolvedValue({});
    firebaseConfig.getAuth.mockReturnValue({ updateUser: mockFbUpdateUser });

    const existing = {
      id: 'pg-u1',
      firebaseUid: 'fb-1',
      email: 'alice@acme.test',
      displayName: 'Old Name',
      role: 'business_user',
    };
    const updated = { ...existing, displayName: 'Alice Updated' };
    userModel.findUserById.mockResolvedValue(existing);
    userModel.updateUser.mockResolvedValue(updated);

    const res = await userService.updateUserProfile(
      'pg-u1',
      { displayName: '  Alice Updated  ', role: 'admin' },
      { id: 'pg-u1', uid: 'fb-1', email: 'alice@acme.test', role: 'business_user' }
    );

    // Non-admin role escalation stripped
    expect(userModel.updateUser).toHaveBeenCalledWith('pg-u1', { displayName: 'Alice Updated' });
    expect(mockFbUpdateUser).toHaveBeenCalledWith('fb-1', { displayName: 'Alice Updated' });
    expect(redisService.invalidateSessionsByUserId).toHaveBeenCalledWith('pg-u1');
    expect(auditLogModel.createAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'pg-u1',
        action: 'user.profile_updated',
        entityType: 'user',
        entityId: 'pg-u1',
        metadata: expect.objectContaining({
          updatedFields: ['displayName'],
          isSelfUpdate: true,
        }),
      })
    );
    expect(res.displayName).toBe('Alice Updated');
  });

  test('rejects updating another user profile when caller is not admin', async () => {
    userModel.findUserById.mockResolvedValue({
      id: 'pg-u2',
      firebaseUid: 'fb-2',
      email: 'bob@acme.test',
      displayName: 'Bob',
      role: 'business_user',
    });

    await expect(
      userService.updateUserProfile(
        'pg-u2',
        { displayName: 'Hacked' },
        { id: 'pg-u1', uid: 'fb-1', email: 'alice@acme.test', role: 'business_user' }
      )
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(userModel.updateUser).not.toHaveBeenCalled();
  });
});

describe('userValidation (sync and updateMe)', () => {
  const runValidation = (middleware, body) =>
    new Promise((resolve) => {
      const req = { body };
      middleware(req, {}, (err) => resolve({ err, req }));
    });

  test('validateSyncUser accepts undefined/empty body and valid displayName', async () => {
    const empty = await runValidation(validateSyncUser, undefined);
    expect(empty.err).toBeUndefined();
    expect(empty.req.body).toEqual({});

    const valid = await runValidation(validateSyncUser, { displayName: '  Jane Doe  ' });
    expect(valid.err).toBeUndefined();
    expect(valid.req.body).toEqual({ displayName: 'Jane Doe' });
  });

  test('validateSyncUser rejects 1-character displayName', async () => {
    const short = await runValidation(validateSyncUser, { displayName: 'A' });
    expect(short.err).toMatchObject({ statusCode: 400 });
  });

  test('validateUpdateMe requires displayName >= 2 characters and trims it', async () => {
    const missing = await runValidation(validateUpdateMe, {});
    expect(missing.err).toMatchObject({ statusCode: 400 });

    const blank = await runValidation(validateUpdateMe, { displayName: '   ' });
    expect(blank.err).toMatchObject({ statusCode: 400 });

    const valid = await runValidation(validateUpdateMe, { displayName: '  Jane Doe  ' });
    expect(valid.err).toBeUndefined();
    expect(valid.req.body).toEqual({ displayName: 'Jane Doe' });
  });
});

