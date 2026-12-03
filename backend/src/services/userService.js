const userModel = require('../models/userModel');
const auditLogModel = require('../models/auditLogModel');
const { NotFoundError, ConflictError, BadRequestError, ForbiddenError } = require('../utils/error');
const redisService = require('./redisService');
const { getAuth } = require('../config/firebase');
const logger = require('../utils/logger');

const LEGACY_PLACEHOLDER_NAMES = new Set(['User', 'UATPilot User']);

function isRealDisplayName(name) {
  return typeof name === 'string' && name.trim().length > 0 && !LEGACY_PLACEHOLDER_NAMES.has(name.trim());
}

/**
 * User Business Logic Service
 * Handles user business rules, role authorization limits, and data validation.
 */

/**
 * Get paginated list of users
 */
async function getUsers({ page = 1, limit = 10, role, search }) {
  const parsedPage = Math.max(1, parseInt(page, 10) || 1);
  const parsedLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

  const { users, total } = await userModel.findAllUsers({
    page: parsedPage,
    limit: parsedLimit,
    role,
    search,
  });

  return {
    users,
    page: parsedPage,
    limit: parsedLimit,
    total,
  };
}

/**
 * Get user by Database ID or Firebase UID
 */
async function getUserById(id) {
  if (!id) {
    throw new BadRequestError('User ID is required.');
  }

  // Check if query is UUID or Firebase UID
  let user = await userModel.findUserById(id).catch(() => null);
  if (!user) {
    user = await userModel.findUserByFirebaseUid(id);
  }

  if (!user) {
    throw new NotFoundError(`User with ID '${id}' not found`, 'User');
  }

  return user;
}

/**
 * Get or automatically create authenticated user profile from Firebase token
 */
async function getOrCreateFirebaseUser(reqUser, payload = {}) {
  if (!reqUser || !reqUser.uid) {
    throw new BadRequestError('Invalid authenticated user data.');
  }

  const requestedName = isRealDisplayName(payload?.displayName) ? payload.displayName.trim() : null;
  const tokenName = isRealDisplayName(reqUser.name)
    ? reqUser.name.trim()
    : isRealDisplayName(reqUser.displayName)
      ? reqUser.displayName.trim()
      : null;

  let user = await userModel.findUserByFirebaseUid(reqUser.uid);

  if (!user) {
    // Upsert profile from Firebase
    user = await userModel.upsertFirebaseUser({
      firebaseUid: reqUser.uid,
      email: reqUser.email || `${reqUser.uid}@uatpilot.user`,
      displayName: requestedName || tokenName || null,
      role: reqUser.role || 'business_user',
    });

    // Audit log entry for auto-registration (FR-011: user lifecycle tracking)
    await auditLogModel.createAuditLog({
      actorId: user.id,
      action: 'user.registered',
      entityType: 'user',
      entityId: user.id,
      metadata: {
        email: user.email,
        role: user.role,
        source: 'firebase_auto_sync',
      },
    });
  } else if (!isRealDisplayName(user.displayName) && (requestedName || tokenName)) {
    user = await userModel.updateUser(user.id, { displayName: requestedName || tokenName });
    await redisService.invalidateSessionsByUserId(user.id);
  }

  return user;
}

/**
 * Register a new user in database
 */
async function registerUser(userData) {
  const { firebaseUid, email, displayName, role } = userData;

  if (!firebaseUid || !email) {
    throw new BadRequestError('firebaseUid and email are required fields.');
  }

  // Check existing email
  const existingEmail = await userModel.findUserByEmail(email);
  if (existingEmail) {
    throw new ConflictError(`User with email '${email}' already exists.`);
  }

  // Check existing firebase_uid
  const existingUid = await userModel.findUserByFirebaseUid(firebaseUid);
  if (existingUid) {
    throw new ConflictError(`User with Firebase UID '${firebaseUid}' already exists.`);
  }

  const user = await userModel.createUser({
    firebaseUid,
    email,
    displayName,
    role: role || 'business_user',
  });

  // Audit log entry for explicit registration (FR-011: user lifecycle tracking)
  await auditLogModel.createAuditLog({
    actorId: user.id,
    action: 'user.registered',
    entityType: 'user',
    entityId: user.id,
    metadata: {
      email: user.email,
      role: user.role,
      source: 'explicit_registration',
    },
  });

  return user;
}

/**
 * Update user profile with security & permission checks
 * Invalidates Redis session cache if role changes
 */
async function updateUserProfile(id, updateData, currentUser) {
  const targetUser = await getUserById(id);

  const isSelf = Boolean(
    currentUser &&
      (currentUser.uid === targetUser.firebaseUid ||
        currentUser.id === targetUser.id ||
        currentUser.uid === targetUser.id)
  );
  const isAdmin = currentUser && currentUser.role === 'admin';

  if (!isSelf && !isAdmin) {
    throw new ForbiddenError('You are not authorized to update this user profile.');
  }

  // Restrict sensitive field edits for non-admins
  const sanitizedUpdates = { ...updateData };

  if (!isAdmin) {
    delete sanitizedUpdates.role;
    delete sanitizedUpdates.firebaseUid;
    delete sanitizedUpdates.email;
  }

  if (typeof sanitizedUpdates.displayName === 'string') {
    sanitizedUpdates.displayName = sanitizedUpdates.displayName.trim();
  }

  // Validate role if admin is attempting role update
  if (sanitizedUpdates.role) {
    const validRoles = ['business_user', 'pm_ba', 'business_owner', 'admin'];
    if (!validRoles.includes(sanitizedUpdates.role.toLowerCase())) {
      throw new BadRequestError(`Invalid role. Allowed roles: ${validRoles.join(', ')}`);
    }
  }

  // Track changes for cache invalidation and external sync
  const isRoleChanging = sanitizedUpdates.role && sanitizedUpdates.role.toLowerCase() !== targetUser.role.toLowerCase();
  const isDisplayNameChanging =
    sanitizedUpdates.displayName !== undefined &&
    sanitizedUpdates.displayName !== targetUser.displayName;

  const updatedUser = await userModel.updateUser(targetUser.id, sanitizedUpdates);

  // Sync displayName to Firebase Auth on best-effort basis
  if (isDisplayNameChanging && targetUser.firebaseUid) {
    try {
      const firebaseAuth = getAuth();
      if (firebaseAuth && typeof firebaseAuth.updateUser === 'function') {
        await firebaseAuth.updateUser(targetUser.firebaseUid, {
          displayName: updatedUser.displayName,
        });
      }
    } catch (err) {
      logger.warn('Failed to sync displayName to Firebase Auth', {
        userId: updatedUser.id,
        error: err.message,
      });
    }
  }

  // Audit log entries (FR-011: timestamps + approval authority tracking)
  if (isRoleChanging) {
    // Critical: role changes affect approval authority
    await auditLogModel.createAuditLog({
      actorId: currentUser?.id || null,
      action: 'user.role_changed',
      entityType: 'user',
      entityId: updatedUser.id,
      metadata: {
        targetUserId: updatedUser.id,
        targetUserEmail: updatedUser.email,
        oldRole: targetUser.role,
        newRole: updatedUser.role,
        changedBy: currentUser?.email || 'system',
      },
    });

    logger.info('User role changed, invalidating session cache', {
      userId: updatedUser.id,
      oldRole: targetUser.role,
      newRole: updatedUser.role,
    });
    await redisService.invalidateSessionsByUserId(updatedUser.id);
  } else if (Object.keys(sanitizedUpdates).length > 0 && (isDisplayNameChanging || sanitizedUpdates.displayName === undefined)) {
    // General profile update
    await auditLogModel.createAuditLog({
      actorId: currentUser?.id || null,
      action: 'user.profile_updated',
      entityType: 'user',
      entityId: updatedUser.id,
      metadata: {
        targetUserId: updatedUser.id,
        targetUserEmail: updatedUser.email,
        updatedFields: Object.keys(sanitizedUpdates),
        isSelfUpdate: isSelf,
      },
    });

    if (isDisplayNameChanging) {
      await redisService.invalidateSessionsByUserId(updatedUser.id);
    }
  }

  return updatedUser;
}

/**
 * Delete user profile
 */
async function deleteUserProfile(id, currentUser) {
  const targetUser = await getUserById(id);

  // Prevent self-deletion of primary admin
  if (currentUser && currentUser.uid === targetUser.firebaseUid && currentUser.role === 'admin') {
    throw new BadRequestError('Admin user cannot delete their own account via API.');
  }

  const result = await userModel.deleteUser(targetUser.id);

  // Audit log entry for user deletion (FR-011: audit trail)
  await auditLogModel.createAuditLog({
    actorId: currentUser?.id || null,
    action: 'user.deleted',
    entityType: 'user',
    entityId: targetUser.id,
    metadata: {
      deletedUserId: targetUser.id,
      deletedUserEmail: targetUser.email,
      deletedUserRole: targetUser.role,
      deletedBy: currentUser?.email || 'system',
    },
  });

  return result;
}

/**
 * Update user role (admin only)
 */
async function updateUserRole(id, role, currentUser) {
  const targetUser = await getUserById(id);

  if (!role || !['admin', 'pm_ba', 'business_owner', 'business_user'].includes(role)) {
    throw new BadRequestError('Invalid role specified.');
  }

  // Prevent changing own role
  if (currentUser && currentUser.uid === targetUser.firebaseUid) {
    throw new BadRequestError('Cannot change your own role.');
  }

  const result = await userModel.updateUserRole(targetUser.id, role);

  // Audit log entry for role update
  await auditLogModel.createAuditLog({
    actorId: currentUser?.id || null,
    action: 'user.role_updated',
    entityType: 'user',
    entityId: targetUser.id,
    metadata: {
      targetUserId: targetUser.id,
      oldRole: targetUser.role,
      newRole: role,
      updatedBy: currentUser?.email || 'system',
    },
  });

  return result;
}

module.exports = {
  getUsers,
  getUserById,
  getOrCreateFirebaseUser,
  registerUser,
  updateUserProfile,
  updateUserRole,
  deleteUserProfile,
};
