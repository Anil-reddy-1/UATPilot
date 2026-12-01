/**
 * Signoff Service
 * Business logic for FR-009: AI Sign-Off Summary Generator
 * and FR-010: Business Owner Approval Workflow
 *
 * CRITICAL BR-001 ENFORCEMENT:
 * Sign-off generation MUST be gated by strict validation:
 * - ALL checklist items must be status='completed'
 * - NO issues may be status in ('open', 'assigned')
 * Blocked items are treated as NOT complete per BR-001.
 * This check runs BEFORE any Gemini API call to avoid unnecessary costs.
 */

const pool = require("../config/db");
const signoffModel = require("../models/signoffModel");
const checklistModel = require("../models/checklistModel");
const issueModel = require("../models/issueModel");
const auditLogModel = require("../models/auditLogModel");
const geminiService = require("./geminiService");
const {
  NotFoundError,
  ConflictError,
  BadRequestError,
} = require("../utils/error");
const logger = require("../utils/logger");

/**
 * BR-001 GUARD: Validate checklist is ready for sign-off
 *
 * This function enforces BR-001's requirement that ALL checklist items
 * are complete and NO issues remain open/assigned.
 *
 * Blocked items are treated as not-complete per BR-001's wording:
 * "all checklist items are complete" — a blocked item is not complete.
 *
 * @param {string} checklistId - Checklist UUID
 * @returns {Promise<{valid: boolean, errors: string[], completionStats: object, issueStats: object}>}
 */
async function validateChecklistReadyForSignoff(checklistId) {
  const errors = [];

  // Query 1: Get ALL checklist items with their statuses
  const items = await checklistModel.findChecklistItems(checklistId);

  if (items.length === 0) {
    errors.push("Checklist has no items");
    return {
      valid: false,
      errors,
      completionStats: {
        total: 0,
        completed: 0,
        notCompleted: 0,
        notCompletedItems: [],
      },
      issueStats: {
        total: 0,
        open: 0,
        assigned: 0,
        resolved: 0,
        closed: 0,
        openIssues: [],
      },
    };
  }

  // Check: ALL items must be status='completed'
  // Blocked, pending, in_progress, issue_raised are all considered NOT complete
  const completedItems = items.filter((item) => item.status === "completed");
  const notCompletedItems = items.filter((item) => item.status !== "completed");

  if (notCompletedItems.length > 0) {
    errors.push(
      `${notCompletedItems.length} checklist item(s) are not completed: ${notCompletedItems
        .map((item) => `"${item.description}" (status: ${item.status})`)
        .join(", ")}`,
    );
  }

  const completionStats = {
    total: items.length,
    completed: completedItems.length,
    notCompleted: notCompletedItems.length,
    notCompletedItems: notCompletedItems.map((item) => ({
      id: item.id,
      description: item.description,
      status: item.status,
    })),
  };

  // Query 2: Get ALL issues associated with this checklist's items
  // We need to join through checklist_items to find all issues for this checklist
  const query = `
    SELECT 
      issues.*,
      checklist_items.description as item_description
    FROM issues
    INNER JOIN checklist_items ON issues.checklist_item_id = checklist_items.id
    WHERE checklist_items.checklist_id = $1
    ORDER BY issues.created_at DESC;
  `;

  const issuesResult = await pool.query(query, [checklistId]);
  const allIssues = issuesResult.rows;

  // Check: NO issues may be status in ('open', 'assigned')
  const openOrAssignedIssues = allIssues.filter(
    (issue) => issue.status === "open" || issue.status === "assigned",
  );

  if (openOrAssignedIssues.length > 0) {
    errors.push(
      `${openOrAssignedIssues.length} issue(s) are still open or assigned: ${openOrAssignedIssues
        .map(
          (issue) =>
            `"${issue.description}" (status: ${issue.status}, severity: ${issue.severity})`,
        )
        .join(", ")}`,
    );
  }

  const issueStats = {
    total: allIssues.length,
    open: allIssues.filter((i) => i.status === "open").length,
    assigned: allIssues.filter((i) => i.status === "assigned").length,
    resolved: allIssues.filter((i) => i.status === "resolved").length,
    closed: allIssues.filter((i) => i.status === "closed").length,
    openIssues: openOrAssignedIssues.map((issue) => ({
      id: issue.id,
      description: issue.description,
      status: issue.status,
      severity: issue.severity,
    })),
    resolvedIssues: allIssues
      .filter((i) => i.status === "resolved" || i.status === "closed")
      .map((issue) => ({
        description: issue.description,
        severity: issue.severity,
        status: issue.status,
      })),
  };

  return {
    valid: errors.length === 0,
    errors,
    completionStats,
    issueStats,
  };
}

/**
 * Generate AI sign-off summary for a completed checklist
 *
 * FR-009 Implementation with strict BR-001 enforcement:
 * 1. Enforces BR-001 BEFORE calling Gemini (fail-fast to avoid API costs)
 * 2. If validation passes, gathers stats and calls Gemini
 * 3. Stores result in signoffs table with status='ready'
 * 4. Logs audit entry
 *
 * @param {string} checklistId - Checklist UUID
 * @param {string} actorId - User ID who triggered generation (pm_ba or admin)
 * @returns {Promise<object>} Created signoff with checklist details
 * @throws {NotFoundError} If checklist doesn't exist
 * @throws {ConflictError} If BR-001 validation fails
 */
async function generateSignoffSummary(checklistId, actorId) {
  // Verify checklist exists
  const checklist = await checklistModel.findChecklistById(checklistId);
  if (!checklist) {
    throw new NotFoundError(
      `Checklist not found: ${checklistId}`,
      "CHECKLIST_NOT_FOUND",
    );
  }

  // A4: at most one open (draft/ready) sign-off per checklist.
  const existingSignoffs = (await signoffModel.findSignoffsByChecklistId(checklistId)) || [];
  if (existingSignoffs.some((s) => s.status === "approved") || checklist.status === "archived") {
    throw new ConflictError("Checklist is already signed off");
  }
  const existingReady = existingSignoffs.find((s) => s.status === "ready");
  if (existingReady) {
    return withChecklist(existingReady, checklist);
  }
  const existingDraft = existingSignoffs.find((s) => s.status === "draft");

  logger.info("Signoff generation initiated", {
    checklistId,
    releaseName: checklist.releaseName,
    actorId,
  });

  // ===== BR-001 GUARD: MUST RUN BEFORE GEMINI CALL =====
  // This is the ONLY gate that prevents sign-off generation.
  // No API cost is incurred until this validation passes.
  const validation = await validateChecklistReadyForSignoff(checklistId);

  if (!validation.valid) {
    logger.warn("BR-001 validation failed - sign-off generation blocked", {
      checklistId,
      errors: validation.errors,
      completionStats: validation.completionStats,
      issueStats: validation.issueStats,
    });

    throw new ConflictError(
      `Cannot generate sign-off: ${validation.errors.join("; ")}`,
      {
        errors: validation.errors,
        completionStats: validation.completionStats,
        issueStats: validation.issueStats,
      },
    );
  }

  logger.info("BR-001 validation passed - proceeding with Gemini call", {
    checklistId,
    completionStats: validation.completionStats,
    issueStats: validation.issueStats,
  });

  // ===== GEMINI API CALL (only reached if BR-001 passes) =====
  // System instruction for executive summary generation
  const systemInstruction = `You are an expert Release Manager creating an executive sign-off summary for a completed UAT (User Acceptance Testing) phase.

YOUR JOB:
Write a concise, professional, non-technical executive summary confirming that the specific release has successfully completed UAT. 

STRICT GUARDRAILS:
1. MANDATORY INCLUSIONS: You MUST explicitly state the release name, the exact checklist completion count, the exact number of issues raised during UAT, and the exact number of issues resolved.
2. CONFIRMATION OF COMPLETION: You MUST clearly state that there are zero outstanding or open items blocking the release.
3. NO SPECULATION: Do NOT make any claims about overall production readiness, code quality, or future success beyond what the UAT metrics explicitly cover.
4. TONE & LENGTH: Maintain a professional, executive tone. Keep the length between 150 to 250 words.
5. FORMATTING: Return ONLY plain text. Do NOT use any markdown headers (#), bullet points, or bold text. Provide a continuous, readable text summary.`;

  const context = `
Release Name: ${checklist.releaseName}
Checklist Completion: ${validation.completionStats.completed} of ${validation.completionStats.total} items completed
Issues During UAT:
- Total issues raised: ${validation.issueStats.total}
- Resolved: ${validation.issueStats.resolved}
- Closed: ${validation.issueStats.closed}
- Outstanding (open/assigned): ${validation.issueStats.open + validation.issueStats.assigned}

All checklist items have been completed and all issues have been resolved. There are zero outstanding items blocking this release.
`;

  let summaryText;
  const modelName = geminiService.getModelName();

  try {
    // Use the centralized geminiService freeform wrapper to generate the
    // executive summary. Tests can mock `geminiService.generateFreeform`
    // directly which keeps mocking consistent across the codebase.
    const prompt = `${systemInstruction}\n\n${context}`;
    summaryText = await geminiService.generateFreeform(prompt);

    if (!summaryText || summaryText.trim().length === 0) {
      throw new Error("Empty response from Gemini");
    }

    logger.info("Gemini generated sign-off summary", {
      checklistId,
      summaryLength: summaryText.length,
      model: modelName,
    });
  } catch (geminiError) {
    logger.error("Gemini API call failed during sign-off generation", {
      checklistId,
      error: geminiError.message,
    });
    throw new Error(`Failed to generate AI summary: ${geminiError.message}`);
  }

  // ===== STORE SIGNOFF =====
  let signoff;
  try {
    signoff = existingDraft
      ? await signoffModel.updateSignoff(existingDraft.id, {
          generatedByModel: modelName,
          summaryText,
          completionStats: validation.completionStats,
          issueStats: validation.issueStats,
          status: "ready",
          cancelledReason: null,
        })
      : await signoffModel.createSignoff({
          checklistId,
          generatedByModel: modelName,
          summaryText,
          completionStats: validation.completionStats,
          issueStats: validation.issueStats,
          status: "ready", // Ready for business_owner approval
        });
  } catch (err) {
    if (err.code === "23505") {
      // Lost a race with a concurrent generation: return the winner.
      const winner = (await signoffModel.findSignoffsByChecklistId(checklistId)).find((s) =>
        ["ready", "draft"].includes(s.status),
      );
      if (winner) return withChecklist(winner, checklist);
    }
    throw err;
  }

  // ===== AUDIT LOG =====
  await auditLogModel.createAuditLog({
    actorId,
    action: "signoff.generated",
    entityType: "signoff",
    entityId: signoff.id,
    metadata: {
      checklistId,
      releaseName: checklist.releaseName,
      model: modelName,
      completionStats: validation.completionStats,
      issueStats: validation.issueStats,
    },
  });

  logger.info("Sign-off generated successfully", {
    signoffId: signoff.id,
    checklistId,
    status: signoff.status,
  });

  // Workflow H: Notify Business Owner(s) & Coordinator that Sign-Off is ready for human review
  try {
    const notificationService = require("./notificationService");
    await notificationService.notifySignoffReady({
      signoff,
      checklist,
      completionStats: validation.completionStats,
      actorId,
    });
  } catch (notifyErr) {
    logger.error("Sign-off ready notification failed (non-blocking)", {
      signoffId: signoff.id,
      error: notifyErr.message,
    });
  }

  // Return signoff with checklist context
  return {
    ...signoff,
    checklist: {
      id: checklist.id,
      releaseName: checklist.releaseName,
      brdId: checklist.brdId,
    },
  };
}

/**
 * Get signoff by ID
 *
 * @param {string} signoffId - Signoff UUID
 * @returns {Promise<object>} Signoff with related data
 * @throws {NotFoundError} If signoff doesn't exist
 */
function withChecklist(signoff, checklist) {
  return {
    ...signoff,
    checklist: {
      id: checklist.id,
      releaseName: checklist.releaseName,
      brdId: checklist.brdId,
    },
  };
}

async function getSignoffById(signoffId) {
  const signoff = await signoffModel.findSignoffById(signoffId);
  if (!signoff) {
    throw new NotFoundError(
      `Signoff not found: ${signoffId}`,
      "SIGNOFF_NOT_FOUND",
    );
  }
  return signoff;
}

/**
 * Business owner approves or rejects a sign-off
 *
 * FR-010 Implementation with strict BR-002 enforcement:
 * - ONLY business_owner role may call this (enforced in controller + here)
 * - Rejection requires a non-empty reason
 * - On rejection: rolls back checklist status to 'active' (needs rework)
 * - Logs audit entry with decision and reason
 *
 * @param {string} signoffId - Signoff UUID
 * @param {object} params
 * @param {string} params.decision - 'approved' or 'rejected'
 * @param {string} [params.rejectionReason] - Required if decision is 'rejected'
 * @param {string} deciderId - User ID (must be business_owner)
 * @param {string} deciderRole - User role (must be 'business_owner')
 * @returns {Promise<object>} Updated signoff
 * @throws {NotFoundError} If signoff doesn't exist
 * @throws {ConflictError} If signoff is not in 'ready' status
 * @throws {ForbiddenError} If user is not business_owner
 * @throws {BadRequestError} If rejection reason is missing
 */
async function approveOrRejectSignoff(
  signoffId,
  { decision, rejectionReason },
  deciderId,
  deciderRole,
) {
  // BR-002 ENFORCEMENT: Only business_owner may approve/reject
  // This is a redundant check (also enforced in controller middleware)
  // but included here for defense-in-depth
  if (deciderRole !== "business_owner") {
    throw new BadRequestError(
      "Only business_owner role can approve or reject sign-offs",
      "INSUFFICIENT_PERMISSIONS",
    );
  }

  // Verify signoff exists
  const signoff = await signoffModel.findSignoffById(signoffId);
  if (!signoff) {
    throw new NotFoundError(
      `Signoff not found: ${signoffId}`,
      "SIGNOFF_NOT_FOUND",
    );
  }

  // Only allow decision on 'ready' signoffs
  if (signoff.status !== "ready") {
    throw new ConflictError(
      `Cannot make decision on signoff with status '${signoff.status}'. Only 'ready' signoffs can be decided.`,
      "SIGNOFF_NOT_READY",
    );
  }

  // Validate decision
  if (!["approved", "rejected"].includes(decision)) {
    throw new BadRequestError(
      "Decision must be either 'approved' or 'rejected'",
      "INVALID_DECISION",
    );
  }

  // Rejection MUST include a reason (accountability mechanism)
  if (
    decision === "rejected" &&
    (!rejectionReason || rejectionReason.trim().length === 0)
  ) {
    throw new BadRequestError(
      "Rejection reason is required when rejecting a sign-off",
      "REJECTION_REASON_REQUIRED",
    );
  }

  logger.info("Sign-off decision initiated", {
    signoffId,
    checklistId: signoff.checklistId,
    decision,
    deciderId,
    hasRejectionReason: Boolean(rejectionReason),
  });

  // Update signoff with decision
  // A3: re-check readiness at approval time
  if (decision === "approved") {
    const recheck = await validateChecklistReadyForSignoff(signoff.checklistId);
    if (!recheck.valid) {
      await require("./checklistLock").cancelSignoff(signoffId, {
        actor: { id: deciderId },
        reason: "Checklist changed since sign-off was generated",
      });
      throw new ConflictError(
        `Cannot approve: ${recheck.errors.join("; ")}`,
        { errors: recheck.errors, completionStats: recheck.completionStats, issueStats: recheck.issueStats },
      );
    }
  }

  const updateFields = {
    status: decision,
    decidedBy: deciderId,
    decidedAt: new Date().toISOString(),
  };

  if (decision === "rejected") {
    updateFields.rejectionReason = rejectionReason.trim();
  }

  const updatedSignoff = await signoffModel.updateSignoff(signoffId, updateFields, { expectedStatus: "ready" });
  if (!updatedSignoff) {
    throw new ConflictError("This sign-off changed while you were deciding. Reload and try again.");
  }

  // On REJECTION: Roll back checklist status to 'active' (needs rework)
  // This signals to pm_ba that the checklist needs attention
  // We reuse the 'active' enum value rather than adding a new one
  // A5: approval locks the checklist
  if (decision === "approved") {
    await checklistModel.updateChecklist(signoff.checklistId, { status: "archived" });
  }

  if (decision === "rejected") {
    await checklistModel.updateChecklist(signoff.checklistId, {
      status: "active",
    });
    logger.info("Checklist status rolled back to active due to rejection", {
      checklistId: signoff.checklistId,
    });
  }

  // Audit log entry
  await auditLogModel.createAuditLog({
    actorId: deciderId,
    action: "signoff.decided",
    entityType: "signoff",
    entityId: signoffId,
    metadata: {
      decision,
      rejectionReason: decision === "rejected" ? rejectionReason : null,
      checklistId: signoff.checklistId,
      releaseName: signoff.checklist?.releaseName,
    },
  });

  logger.info("Sign-off decision recorded", {
    signoffId,
    decision,
    deciderId,
  });

  // Workflow I: Notify PM/BA Coordinator of Business Owner's decision
  try {
    const userModel = require("../models/userModel");
    const notificationService = require("./notificationService");
    const decider = await userModel.findUserById(deciderId);
    await notificationService.notifySignoffDecision({
      signoff: updatedSignoff,
      checklist: signoff.checklist,
      decider,
      decision,
      comments: decision === "rejected" ? rejectionReason.trim() : null,
    });
  } catch (notifyErr) {
    logger.error("Sign-off decision notification failed (non-blocking)", {
      signoffId,
      error: notifyErr.message,
    });
  }

  return updatedSignoff;
}

/**
 * Get all signoffs with pagination and filtering
 *
 * @param {Object} options
 * @param {number} options.page - Page number
 * @param {number} options.limit - Items per page
 * @param {Object} options.filters - Filter object (status, checklistId)
 * @returns {Promise<Object>} Paginated signoffs
 */
async function getAllSignoffs({ page = 1, limit = 20, filters = {}, user = null }) {
  const scope = user ? (i) => require("./projectAccess").scopeSql(user, "brds", i) : null;
  const signoffs = await signoffModel.findAllSignoffs({ page, limit, filters, scope });
  const totalCount = await signoffModel.countSignoffs(filters, scope);

  const totalPages = Math.ceil(totalCount / limit);

  logger.debug("All signoffs retrieved", {
    page,
    limit,
    totalCount,
    filters,
  });

  return {
    signoffs,
    pagination: {
      currentPage: page,
      totalPages,
      totalCount,
      limit,
    },
  };
}

module.exports = {
  generateSignoffSummary,
  getSignoffById,
  approveOrRejectSignoff,
  validateChecklistReadyForSignoff, // Exported for testing
  getAllSignoffs,
};
