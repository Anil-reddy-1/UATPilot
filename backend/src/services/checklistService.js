/**
 * Checklist Business Logic Service
 * Handles checklist generation, retrieval, and management
 */

const checklistModel = require("../models/checklistModel");
const auditLogModel = require("../models/auditLogModel");
const brdModel = require("../models/brdModel");
const geminiService = require("./geminiService");
const geminiCacheService = require("./geminiCacheService");
const {
  NotFoundError,
  BadRequestError,
  ServiceUnavailableError,
  ConflictError,
  ForbiddenError,
} = require("../utils/error");
const fileStorageService = require("./fileStorageService");
const fsp = require("fs/promises");
const logger = require("../utils/logger");
const checklistLock = require("./checklistLock");
const projectAccess = require("./projectAccess");

/**
 * Generate checklist from a BRD using Gemini AI
 * Includes Redis cache check, Gemini generation, database creation, and audit logging
 *
 * @param {string} brdId - BRD UUID
 * @param {string} generatedBy - User ID who triggered generation
 * @returns {Promise<Object>} Created checklist with items
 */
async function generateChecklistFromBrd(brdId, generatedBy) {
  // 1. Fetch BRD
  const brd = await brdModel.findBrdById(brdId);
  if (!brd) {
    throw new NotFoundError(`BRD with ID '${brdId}' not found`, "BRD");
  }

  // 2. Validate BRD status and raw_text
  if (brd.status !== "uploaded") {
    throw new BadRequestError(
      `BRD status must be 'uploaded' to generate checklist. Current status: ${brd.status}`,
    );
  }

  if (!brd.rawText || brd.rawText.trim().length === 0) {
    throw new BadRequestError(
      "BRD has no extracted text. Text extraction may have failed.",
    );
  }

  // 3. Check if checklist already exists for this BRD
  const existingChecklists = await checklistModel.findChecklistsByBrdId(brdId);
  if (existingChecklists.length > 0) {
    logger.info("Checklist already exists for BRD", {
      brdId,
      checklistId: existingChecklists[0].id,
    });
    // Return existing checklist with items
    const items = await checklistModel.findChecklistItems(
      existingChecklists[0].id,
    );
    return {
      checklist: existingChecklists[0],
      items,
    };
  }

  // 4. Check Redis cache (via geminiCacheService)
  logger.info("Checking Gemini cache for BRD", { brdId });
  const cachedResult = await geminiCacheService.checkCache(brd.rawText);

  let generationResult;
  if (cachedResult) {
    logger.info("Gemini cache hit - using cached checklist", { brdId });
    generationResult = cachedResult;
  } else {
    // 5. Generate checklist with Gemini (cache miss)
    logger.info("Gemini cache miss - calling API", { brdId });
    try {
      generationResult = await geminiService.generateChecklist(brd.rawText);

      // Cache the result for future use
      await geminiCacheService.cacheGeminiResponse(
        brd.rawText,
        generationResult,
      );
    } catch (error) {
      logger.error("Gemini generation failed", { brdId, error: error.message });
      throw new ServiceUnavailableError(
        `Failed to generate checklist: ${error.message}`,
        "GEMINI_GENERATION_FAILED",
      );
    }
  }

  // 6. Create checklist record
  const modelName = geminiService.getModelName();
  const checklist = await checklistModel.createChecklist({
    brdId,
    releaseName: brd.releaseName,
    generatedByModel: modelName,
    status: "draft",
  });

  logger.info("Checklist record created", { checklistId: checklist.id, brdId });

  // 7. Create checklist items
  const items = [];
  for (const item of generationResult.items) {
    const checklistItem = await checklistModel.createChecklistItem({
      checklistId: checklist.id,
      sourceAcReference: item.source_reference,
      description: item.description,
      status: "pending",
    });
    items.push(checklistItem);
  }

  logger.info("Checklist items created", {
    checklistId: checklist.id,
    itemCount: items.length,
  });

  // 8. Update BRD status to 'processed'
  await brdModel.updateBrd(brdId, { status: "processed" });
  logger.info("BRD status updated to processed", { brdId });

  // 9. Create audit log entry (actor_id = null for AI/system action)
  await auditLogModel.createAuditLog({
    actorId: null, // System/AI action - no human actor
    action: "checklist.generated",
    entityType: "checklist",
    entityId: checklist.id,
    metadata: {
      brd_id: brdId,
      checklist_id: checklist.id,
      item_count: items.length,
      model: modelName,
      triggered_by: generatedBy,
      from_cache: !!cachedResult,
    },
  });

  logger.info("Audit log created for checklist generation", {
    checklistId: checklist.id,
  });

  return {
    checklist,
    items,
  };
}

/**
 * Get checklist with items
 * Filters items by assigned_to if user is business_user role
 *
 * @param {string} checklistId - Checklist UUID
 * @param {Object} user - Authenticated user (from req.user)
 * @returns {Promise<Object>} Checklist with items
 */
async function getChecklistWithItems(checklistId, user) {
  const checklist = await checklistModel.findChecklistById(checklistId);
  if (!checklist) {
    throw new NotFoundError(
      `Checklist with ID '${checklistId}' not found`,
      "Checklist",
    );
  }

  // Filter items by assigned_to if user is business_user
  let items;
  if (user.role === "business_user") {
    logger.debug("Filtering checklist items for business_user", {
      checklistId,
      userId: user.id,
    });
    items = await checklistModel.findChecklistItems(checklistId, user.id);
  } else {
    // pm_ba, business_owner, admin see all items
    items = await checklistModel.findChecklistItems(checklistId);
  }

  return {
    checklist,
    items,
  };
}

/**
 * Update checklist status (e.g., draft -> active)
 *
 * @param {string} checklistId - Checklist UUID
 * @param {string} status - New status
 * @param {string} actorId - User ID performing the action
 * @returns {Promise<Object>} Updated checklist
 */
async function updateChecklistStatus(checklistId, status, actorId) {
  const checklist = await checklistModel.findChecklistById(checklistId);
  if (!checklist) {
    throw new NotFoundError(
      `Checklist with ID '${checklistId}' not found`,
      "Checklist",
    );
  }

  const updatedChecklist = await checklistModel.updateChecklist(checklistId, {
    status,
  });

  // Audit log
  await auditLogModel.createAuditLog({
    actorId,
    action: "checklist.status_changed",
    entityType: "checklist",
    entityId: checklistId,
    metadata: {
      old_status: checklist.status,
      new_status: status,
    },
  });

  logger.info("Checklist status updated", {
    checklistId,
    oldStatus: checklist.status,
    newStatus: status,
  });

  return updatedChecklist;
}

/**
 * Update checklist fields (status and/or description)
 */
async function updateChecklist(checklistId, updateFields, actorId) {
  const checklist = await checklistModel.findChecklistById(checklistId);
  if (!checklist) {
    throw new NotFoundError(
      `Checklist with ID '${checklistId}' not found`,
      "Checklist",
    );
  }

  if (updateFields.status === "draft" && checklist.status !== "draft") {
    throw new BadRequestError("An activated checklist cannot be moved back to draft");
  }
  if (checklist.status === "archived") {
    throw new ConflictError("Checklist is signed off");
  }

  const allowedUpdate = {};
  if (updateFields.status !== undefined)
    allowedUpdate.status = updateFields.status;
  if (updateFields.description !== undefined)
    allowedUpdate.description = updateFields.description;

  const updatedChecklist = await checklistModel.updateChecklist(
    checklistId,
    allowedUpdate,
  );

  // Audit log
  await auditLogModel.createAuditLog({
    actorId,
    action: "checklist.updated",
    entityType: "checklist",
    entityId: checklistId,
    metadata: {
      updated_fields: Object.keys(allowedUpdate),
      old_values: {
        status: checklist.status,
        description: checklist.description || null,
      },
    },
  });

  logger.info("Checklist updated", {
    checklistId,
    updatedFields: Object.keys(allowedUpdate),
    actorId,
  });

  return updatedChecklist;
}

/**
 * Update checklist item
 * Used for PM/BA editing items in draft mode
 * Schedules/updates reminder in Redis if due_at changes
 *
 * @param {string} itemId - Checklist item UUID
 * @param {Object} updateFields - Fields to update
 * @param {string} actorId - User ID performing the action
 * @returns {Promise<Object>} Updated checklist item
 */
async function updateChecklistItem(itemId, updateFields, user) {
  const redisService = require("./redisService");
  const actorId = user.id;

  // Fetch existing item to check for changes
  const existingItem = await checklistModel.findChecklistItemById(itemId);
  if (!existingItem) {
    throw new NotFoundError(
      `Checklist item with ID '${itemId}' not found`,
      "ChecklistItem",
    );
  }

  if (updateFields.groupId) {
    await assertGroupBelongsToChecklist(updateFields.groupId, existingItem.checklistId);
  }

  const changed = diffItemFields(existingItem, updateFields);
  const groupChanged =
    updateFields.groupId !== undefined && (updateFields.groupId || null) !== (existingItem.groupId || null);
  if (Object.keys(changed).length > 0 || groupChanged) {
    await checklistLock.assertChecklistEditable(existingItem.checklistId, {
      actor: user,
      reason: `${actorName(user)} edited item "${existingItem.description}"`,
    });
  }

  const updatedItem = await checklistModel.updateChecklistItem(
    itemId,
    updateFields,
  );

  // Schedule/update reminder if due_at was set or changed
  if (updateFields.dueAt !== undefined) {
    if (updateFields.dueAt) {
      // due_at was set or changed - schedule/update reminder
      const dueAtTimestamp = Math.floor(
        new Date(updateFields.dueAt).getTime() / 1000,
      );
      await redisService.scheduleReminder(itemId, dueAtTimestamp);
      logger.debug("Scheduled/updated reminder for item", {
        itemId,
        dueAt: updateFields.dueAt,
      });
    } else if (existingItem.dueAt && !updateFields.dueAt) {
      // due_at was cleared - cancel reminder
      await redisService.cancelReminder(itemId);
      logger.debug("Cancelled reminder for item (due_at cleared)", { itemId });
    }
  }

  // Audit log
  await auditLogModel.createAuditLog({
    actorId,
    action: "checklist_item.updated",
    entityType: "checklist_item",
    entityId: itemId,
    metadata: {
      checklist_id: existingItem.checklistId,
      updated_fields: Object.keys(updateFields),
      changed,
    },
  });

  logger.info("Checklist item updated", { itemId, actorId });

  try {
    await require("./itemUpdateNotifier").onItemEdited({
      item: updatedItem,
      previousItem: existingItem,
      changed,
      editor: user,
    });
  } catch (notifyErr) {
    logger.error("Item-updated notification failed (non-blocking)", { itemId, error: notifyErr.message });
  }

  return { item: updatedItem, changed, previousItem: existingItem };
}

const SUBSTANTIVE_ITEM_FIELDS = ["description", "sourceAcReference", "dueAt"];

function normalizeFieldValue(field, value) {
  if (value === undefined || value === null || value === "") return null;
  if (field === "dueAt") return new Date(value).toISOString();
  return String(value);
}

/**
 * Substantive fields that actually changed: { field: { from, to } }
 */
function diffItemFields(existingItem, updateFields) {
  const changed = {};
  for (const field of SUBSTANTIVE_ITEM_FIELDS) {
    if (updateFields[field] === undefined) continue;
    const from = normalizeFieldValue(field, existingItem[field]);
    const to = normalizeFieldValue(field, updateFields[field]);
    if (from !== to) changed[field] = { from, to };
  }
  return changed;
}

function actorName(user) {
  return (user && (user.name || user.displayName || user.email)) || "Someone";
}

async function assertGroupBelongsToChecklist(groupId, checklistId) {
  const group = await require("../models/checklistGroupModel").findGroupById(groupId);
  if (!group || group.checklistId !== checklistId) {
    throw new BadRequestError("Group does not belong to this checklist");
  }
}

async function assertProjectMember(checklistId, userId) {
  const projectId = await projectAccess.projectIdForChecklist(checklistId);
  const projectModel = require("../models/projectModel");
  if (!projectId || !(await projectModel.isMember(projectId, userId))) {
    throw new BadRequestError("Assignee must be a member of this project");
  }
}

/**
 * Add a checklist item (PM/admin). Optional group and member assignee.
 */
async function addChecklistItem(checklistId, fields, user) {
  const checklist = await checklistModel.findChecklistById(checklistId);
  if (!checklist) {
    throw new NotFoundError(`Checklist with ID '${checklistId}' not found`, "Checklist");
  }
  if (fields.groupId) await assertGroupBelongsToChecklist(fields.groupId, checklistId);
  if (fields.assignedTo) await assertProjectMember(checklistId, fields.assignedTo);

  await checklistLock.assertChecklistEditable(checklistId, {
    actor: user,
    reason: `${actorName(user)} added an item`,
  });

  const item = await checklistModel.createChecklistItem({
    checklistId,
    description: fields.description,
    sourceAcReference: fields.sourceAcReference || null,
    dueAt: fields.dueAt || null,
    groupId: fields.groupId || null,
  });

  await auditLogModel.createAuditLog({
    actorId: user.id,
    action: "checklist_item.created",
    entityType: "checklist_item",
    entityId: item.id,
    metadata: { checklist_id: checklistId, description: item.description },
  });

  if (fields.assignedTo) {
    return assignChecklistItem(item.id, fields.assignedTo, user, { skipLock: true });
  }
  if (item.dueAt) {
    // Unassigned items don't get reminders until assigned.
  }
  return item;
}

/**
 * Delete checklist item
 * Used for PM/BA removing items in draft mode
 *
 * @param {string} itemId - Checklist item UUID
 * @param {string} actorId - User ID performing the action
 * @returns {Promise<Object>} Deleted checklist item
 */
async function deleteChecklistItem(itemId, user) {
  const actorId = user.id;
  const existing = await checklistModel.findChecklistItemById(itemId);
  if (existing) {
    await checklistLock.assertChecklistEditable(existing.checklistId, {
      actor: user,
      reason: `${actorName(user)} deleted an item`,
    });
  }
  const deletedItem = await checklistModel.deleteChecklistItem(itemId);

  if (!deletedItem) {
    throw new NotFoundError(
      `Checklist item with ID '${itemId}' not found`,
      "ChecklistItem",
    );
  }

  // Audit log
  await auditLogModel.createAuditLog({
    actorId,
    action: "checklist_item.deleted",
    entityType: "checklist_item",
    entityId: itemId,
    metadata: {
      checklist_id: deletedItem.checklistId,
      description: deletedItem.description,
    },
  });

  logger.info("Checklist item deleted", { itemId, actorId });

  return deletedItem;
}

/**
 * Assign a checklist item to a business_user
 * Validates target user has business_user role
 * Schedules reminder in Redis if due_at is set
 *
 * @param {string} itemId - Checklist item UUID
 * @param {string} assignedTo - User ID to assign to
 * @param {string} actorId - User ID performing the action
 * @returns {Promise<Object>} Updated checklist item
 */
async function assignChecklistItem(itemId, assignedTo, actorOrId, { skipLock = false } = {}) {
  const userModel = require("../models/userModel");
  const redisService = require("./redisService");
  const actor = typeof actorOrId === "object" && actorOrId ? actorOrId : { id: actorOrId };
  const actorId = actor.id;

  // Fetch the checklist item
  const item = await checklistModel.findChecklistItemById(itemId);
  if (!item) {
    throw new NotFoundError(
      `Checklist item with ID '${itemId}' not found`,
      "ChecklistItem",
    );
  }
  const parentChecklist = await checklistModel.findChecklistById(item.checklistId);
  if (parentChecklist && parentChecklist.status === "draft") {
    throw new ConflictError("Activate the checklist before assigning items");
  }
  await assertProjectMember(item.checklistId, assignedTo);
  if (!skipLock && item.assignedTo !== assignedTo) {
    await checklistLock.assertChecklistEditable(item.checklistId, {
      actor,
      reason: `${actorName(actor)} reassigned an item`,
    });
  }

  // Fetch the target user
  const targetUser = await userModel.findUserById(assignedTo);
  if (!targetUser) {
    throw new NotFoundError(`User with ID '${assignedTo}' not found`, "User");
  }

  // Validate target user has business_user role
  if (targetUser.role !== "business_user") {
    throw new BadRequestError(
      `Cannot assign checklist item to user with role '${targetUser.role}'. Only business_user role can be assigned checklist items.`,
    );
  }

  // Update assignment
  const updatedItem = await checklistModel.updateChecklistItem(itemId, {
    assignedTo,
  });

  // Schedule reminder in Redis if due_at is set
  if (updatedItem.dueAt) {
    const dueAtTimestamp = Math.floor(
      new Date(updatedItem.dueAt).getTime() / 1000,
    );
    await redisService.scheduleReminder(itemId, dueAtTimestamp);
    logger.debug("Scheduled reminder for assigned item", {
      itemId,
      dueAt: updatedItem.dueAt,
    });
  }

  // Audit log
  await auditLogModel.createAuditLog({
    actorId,
    action: "checklist_item.assigned",
    entityType: "checklist_item",
    entityId: itemId,
    metadata: {
      checklist_id: item.checklistId,
      assigned_to: assignedTo,
      assigned_to_email: targetUser.email,
      previous_assignee: item.assignedTo,
    },
  });

  logger.info("Checklist item assigned", {
    itemId,
    assignedTo,
    assignedToEmail: targetUser.email,
    actorId,
  });

  // Trigger UAT Assignment (A) + Assignment Confirmation (B) emails after DB persistence
  if (item.assignedTo !== assignedTo) {
    try {
      const notificationService = require("./notificationService");
      const minuteBucket = new Date().toISOString().slice(0, 16);
      await notificationService.notifyAssignment({
        checklistId: item.checklistId,
        assignee: targetUser,
        actorId,
        assignedCount: 1,
        dueAt: updatedItem.dueAt,
        itemDescription: updatedItem.description,
        idempotencyBase: `assign:${itemId}:${assignedTo}:${minuteBucket}`,
      });
    } catch (notifyErr) {
      logger.error("Assignment notification failed (non-blocking)", {
        itemId,
        assignedTo,
        error: notifyErr.message,
      });
    }
  }

  return updatedItem;
}

/**
 * Valid status transitions state machine
 * Prevents illegal transitions server-side
 */
const VALID_STATUS_TRANSITIONS = {
  pending: ["in_progress", "blocked"],
  in_progress: ["completed", "blocked", "pending"],
  completed: ["pending"], // Allow reopening
  blocked: ["pending", "in_progress"],
  issue_raised: ["pending", "in_progress"], // Can be unblocked after issue resolution
};

/**
 * Validate status transition
 * @param {string} currentStatus - Current item status
 * @param {string} newStatus - Requested new status
 * @throws {BadRequestError} If transition is invalid
 */
function validateStatusTransition(currentStatus, newStatus) {
  // Same status is always allowed (no-op)
  if (currentStatus === newStatus) {
    return;
  }

  const allowedTransitions = VALID_STATUS_TRANSITIONS[currentStatus] || [];
  if (!allowedTransitions.includes(newStatus)) {
    throw new BadRequestError(
      `Invalid status transition from '${currentStatus}' to '${newStatus}'. Allowed transitions: ${allowedTransitions.join(", ")}`,
    );
  }
}

/**
 * Update checklist item status with state validation
 * Enforces business_user can only update their own items
 * Rejects direct writes of issue_raised status
 * Cancels reminder in Redis if status becomes completed/blocked
 *
 * @param {string} itemId - Checklist item UUID
 * @param {Object} updateData - { status, comment?, evidence_url? }
 * @param {Object} user - Authenticated user (from req.user)
 * @returns {Promise<Object>} Updated checklist item
 */
async function updateChecklistItemStatus(itemId, updateData, user) {
  const redisService = require("./redisService");
  const { status, comment, evidence_url } = updateData;

  // Fetch the checklist item
  const item = await checklistModel.findChecklistItemById(itemId);
  if (!item) {
    throw new NotFoundError(
      `Checklist item with ID '${itemId}' not found`,
      "ChecklistItem",
    );
  }

  // Reject direct writes of issue_raised status
  if (status === "issue_raised") {
    throw new BadRequestError(
      `Cannot set status to 'issue_raised' directly. This status is set automatically by the issue creation flow.`,
    );
  }

  // Authorization check: business_user can only update their own items
  if (user.role === "business_user") {
    if (!item.assignedTo || item.assignedTo !== user.id) {
      throw new BadRequestError(
        "Business users can only update checklist items assigned to them",
      );
    }
  }
  // pm_ba and admin can update any item (override capability)

  // Validate status transition
  validateStatusTransition(item.status, status);

  if (item.status === "completed" && status !== "completed") {
    await checklistLock.assertChecklistEditable(item.checklistId, {
      actor: user,
      reason: `${actorName(user)} reopened an item`,
    });
  } else {
    const parent = await checklistModel.findChecklistById(item.checklistId);
    if (parent && parent.status === "archived") {
      throw new ConflictError("Checklist is signed off");
    }
  }

  // Prepare update fields
  const updateFields = { status };
  if (comment !== undefined) updateFields.comment = comment;
  if (evidence_url !== undefined) updateFields.evidenceUrl = evidence_url;

  // Set completed_at timestamp if status is completed
  if (status === "completed") {
    updateFields.completedAt = new Date();
  }

  // Clear completed_at if reopening from completed state
  if (item.status === "completed" && status !== "completed") {
    updateFields.completedAt = null;
  }

  // Update the item
  const updatedItem = await checklistModel.updateChecklistItem(
    itemId,
    updateFields,
  );

  // Cancel reminder in Redis if item is completed or blocked
  if (["completed", "blocked", "issue_raised"].includes(status)) {
    await redisService.cancelReminder(itemId);
    logger.debug("Cancelled reminder for item", {
      itemId,
      status,
    });
  }

  // Audit log with before/after status
  await auditLogModel.createAuditLog({
    actorId: user.id,
    action: "checklist_item.status_changed",
    entityType: "checklist_item",
    entityId: itemId,
    metadata: {
      checklist_id: item.checklistId,
      old_status: item.status,
      new_status: status,
      comment: comment || null,
      evidence_url: evidence_url || null,
    },
  });

  logger.info("Checklist item status updated", {
    itemId,
    oldStatus: item.status,
    newStatus: status,
    actorId: user.id,
  });

  // Auto-generate signoff if this was the last item to complete
  if (status === "completed") {
    await checkAndAutoGenerateSignoff(item.checklistId, user.id);
  }

  return updatedItem;
}

/**
 * Get checklist progress statistics
 * Returns aggregate counts by status and percentage complete
 *
 * @param {string} checklistId - Checklist UUID
 * @returns {Promise<Object>} Progress statistics
 */
async function getChecklistProgress(checklistId) {
  // Verify checklist exists
  const checklist = await checklistModel.findChecklistById(checklistId);
  if (!checklist) {
    throw new NotFoundError(
      `Checklist with ID '${checklistId}' not found`,
      "Checklist",
    );
  }

  const progress = await checklistModel.getChecklistProgress(checklistId);

  logger.debug("Checklist progress retrieved", {
    checklistId,
    total: progress.total,
    completed: progress.completed,
    percentComplete: progress.percentComplete,
  });

  return {
    checklistId,
    releaseName: checklist.releaseName,
    progress,
  };
}

/**
 * Get all checklist items assigned to a specific user
 * Used by business_user dashboard to display all their assigned tasks
 *
 * @param {string} userId - User ID (UUID)
 * @param {Object} filters - Optional filters: status, checklistId
 * @returns {Promise<Array>} Array of checklist items with checklist and BRD details
 */
async function getMyChecklistItems(userId, filters = {}, user = null) {
  const scope = user ? (i) => projectAccess.scopeSql(user, "brds", i) : null;
  const items = await checklistModel.findMyChecklistItems(userId, filters, scope);

  logger.debug("User checklist items retrieved", {
    userId,
    itemCount: items.length,
    filters,
  });

  return items;
}

/**
 * Get all checklists with pagination and filtering
 * Used by PM/BA to view all checklists
 *
 * @param {Object} options
 * @param {number} options.page - Page number
 * @param {number} options.limit - Items per page
 * @param {Object} options.filters - Filter object (status, releaseName)
 * @returns {Promise<Object>} Paginated checklists with item counts
 */
async function getAllChecklists({ page = 1, limit = 20, filters = {}, user = null }) {
  const scope = user ? (i) => projectAccess.scopeSql(user, "brds", i) : null;
  const checklists = await checklistModel.findAllChecklists({
    page,
    limit,
    filters,
    scope,
  });
  const totalCount = await checklistModel.countChecklists(filters, scope);

  const totalPages = Math.ceil(totalCount / limit);

  logger.debug("All checklists retrieved", {
    page,
    limit,
    totalCount,
    filters,
  });

  return {
    checklists,
    pagination: {
      currentPage: page,
      totalPages,
      totalCount,
      limit,
    },
  };
}

/**
 * Attach a screenshot to a checklist item as test evidence, replacing any
 * previous one. Testers may only attach to tests assigned to them.
 * The temp file is always consumed (stored or deleted).
 *
 * @param {string} itemId
 * @param {{ path: string, originalname: string }} file - multer temp file
 * @param {Object} user
 */
async function uploadChecklistItemEvidence(itemId, file, user) {
  const discard = () => (file ? fsp.unlink(file.path).catch(() => {}) : Promise.resolve());
  try {
    if (!file) throw new BadRequestError('Attach a screenshot in the "file" field');

    const item = await checklistModel.findChecklistItemById(itemId);
    if (!item) throw new NotFoundError(`Checklist item with ID '${itemId}' not found`, "ChecklistItem");

    if (user.role === "business_user" && item.assignedTo !== user.id) {
      throw new ForbiddenError("You can only attach screenshots to tests assigned to you");
    }

    const parent = await checklistModel.findChecklistById(item.checklistId);
    if (parent && parent.status === "archived") throw new ConflictError("Checklist is signed off");

    const kind = await fileStorageService.detectImageType(file.path);
    if (!kind) throw new BadRequestError("That file isn't a PNG, JPG, WebP or GIF image");

    const stored = await fileStorageService.saveEvidenceFile(file.path, kind.ext);
    const { item: updated, previousPath } = await checklistModel.setChecklistItemEvidencePath(itemId, stored);
    if (previousPath) await fileStorageService.deleteEvidenceFile(previousPath);

    await auditLogModel.createAuditLog({
      actorId: user.id,
      action: "checklist_item.evidence_uploaded",
      entityType: "checklist_item",
      entityId: itemId,
      metadata: {
        checklist_id: item.checklistId,
        file_type: kind.type,
        replaced: Boolean(previousPath),
      },
    });

    return updated;
  } catch (error) {
    await discard();
    throw error;
  }
}

/** Absolute path + content type of an item's screenshot, or NotFound. */
async function getChecklistItemEvidence(itemId) {
  const name = await checklistModel.findChecklistItemEvidencePath(itemId);
  const fullPath = name && fileStorageService.evidenceFilePath(name);
  if (!fullPath) throw new NotFoundError("This test has no screenshot", "Evidence");
  try {
    await fsp.access(fullPath);
  } catch {
    throw new NotFoundError("The screenshot file is missing", "Evidence");
  }
  return { fullPath, contentType: fileStorageService.evidenceContentType(name) };
}

module.exports = {
  uploadChecklistItemEvidence,
  getChecklistItemEvidence,
  addChecklistItem,
  generateChecklistFromBrd,
  getChecklistWithItems,
  updateChecklistStatus,
  updateChecklist,
  updateChecklistItem,
  deleteChecklistItem,
  assignChecklistItem,
  updateChecklistItemStatus,
  getChecklistProgress,
  getMyChecklistItems,
  getAllChecklists,
};

/**
 * Check if all checklist items are completed and auto-generate signoff
 * Called after each item status update to "completed"
 * Only generates if:
 * 1. All items are completed
 * 2. No open/assigned issues exist
 * 3. No signoff already exists for this checklist
 * 
 * @param {string} checklistId - Checklist UUID
 * @param {string} actorId - User ID who completed the item
 */
async function checkAndAutoGenerateSignoff(checklistId, actorId) {
  try {
    const signoffModel = require("../models/signoffModel");
    const signoffService = require("./signoffService");

    // Check if signoff already exists for this checklist
    const existingSignoffs = await signoffModel.findSignoffsByChecklistId(checklistId);
    const blocking = (existingSignoffs || []).filter((s) => ["ready", "approved"].includes(s.status));
    if (blocking.length > 0) {
      logger.debug("Signoff already exists for checklist, skipping auto-generation", {
        checklistId,
        existingSignoffId: blocking[0].id,
      });
      return;
    }

    // Validate if checklist is ready for signoff (BR-001 check)
    const validation = await signoffService.validateChecklistReadyForSignoff(checklistId);

    if (validation.valid) {
      logger.info("All checklist items completed - auto-generating signoff", {
        checklistId,
        actorId,
        completionStats: validation.completionStats,
      });

      // Auto-generate the signoff
      await signoffService.generateSignoffSummary(checklistId, actorId);
      
      logger.info("Signoff auto-generated successfully", {
        checklistId,
      });
    } else {
      logger.debug("Checklist not ready for signoff - validation failed", {
        checklistId,
        errors: validation.errors,
      });
    }
  } catch (error) {
    // Don't throw - auto-generation failure shouldn't block item update
    logger.error("Auto-signoff generation failed", {
      checklistId,
      error: error.message,
      stack: error.stack,
    });
  }
}
