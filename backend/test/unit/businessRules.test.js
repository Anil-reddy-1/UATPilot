/**
 * Unit Tests for Business Rule Guards
 * Tests BR-001 and BR-002 enforcement in sign-off generation and approval
 *
 * BR-001: Sign-off generation requires ALL items complete + NO open issues
 * BR-002: Only business_owner can approve/reject sign-offs (human gate)
 */

// Mock dependencies before requiring modules
jest.mock("../../src/config/db");
jest.mock("../../src/models/checklistModel");
jest.mock("../../src/models/signoffModel");
jest.mock("../../src/models/auditLogModel", () => ({
  createAuditLog: jest.fn().mockResolvedValue({ id: "audit-123" }),
}));
jest.mock("../../src/services/geminiService", () => ({
  getModelName: jest.fn().mockReturnValue("gemini-test-model"),
  generateFreeform: jest
    .fn()
    .mockResolvedValue("Mock executive summary for testing"),
}));
jest.mock("@google/generative-ai", () => {
  return {
    GoogleGenerativeAI: jest.fn().mockImplementation(() => ({
      getGenerativeModel: jest.fn().mockReturnValue({
        generateContent: jest.fn().mockResolvedValue({
          response: {
            text: () => "Mock executive summary for testing",
          },
        }),
      }),
    })),
  };
});
jest.mock("../../src/utils/logger", () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
}));

const signoffService = require("../../src/services/signoffService");
const checklistModel = require("../../src/models/checklistModel");
const signoffModel = require("../../src/models/signoffModel");
const pool = require("../../src/config/db");
const {
  ConflictError,
  BadRequestError,
  NotFoundError,
} = require("../../src/utils/error");

describe("BR-001: Sign-Off Generation Guard (Prompt 14)", () => {
  const mockChecklistId = "checklist-123";
  const mockActorId = "pm-456";

  beforeEach(() => {
    jest.clearAllMocks();

    // Ensure geminiService.generateFreeform mock is set for each test
    const mockedGemini = require("../../src/services/geminiService");
    if (mockedGemini && mockedGemini.generateFreeform) {
      mockedGemini.generateFreeform.mockResolvedValue(
        "Mock executive summary for testing",
      );
    }

    // Default checklist mock
    checklistModel.findChecklistById.mockResolvedValue({
      id: mockChecklistId,
      releaseName: "Release 1.2.3",
      brdId: "brd-789",
    });
  });

  describe("BR-001 Valid Cases - Should Allow Generation", () => {
    test("should generate signoff when all items completed and no open issues", async () => {
      // All items completed
      checklistModel.findChecklistItems.mockResolvedValue([
        { id: "item-1", description: "Test login", status: "completed" },
        { id: "item-2", description: "Test logout", status: "completed" },
        {
          id: "item-3",
          description: "Test reset password",
          status: "completed",
        },
      ]);

      // No issues at all
      pool.query.mockResolvedValue({ rows: [] });

      signoffModel.createSignoff.mockResolvedValue({
        id: "signoff-123",
        checklistId: mockChecklistId,
        status: "ready",
        summaryText: "Mock summary",
      });

      const result = await signoffService.generateSignoffSummary(
        mockChecklistId,
        mockActorId,
      );

      expect(result.id).toBe("signoff-123");
      expect(result.status).toBe("ready");
      expect(signoffModel.createSignoff).toHaveBeenCalled();
    });

    test("should allow generation when all items completed and all issues resolved/closed", async () => {
      // All items completed
      checklistModel.findChecklistItems.mockResolvedValue([
        { id: "item-1", description: "Test feature A", status: "completed" },
        { id: "item-2", description: "Test feature B", status: "completed" },
      ]);

      // Issues exist but all are resolved or closed
      pool.query.mockResolvedValue({
        rows: [
          {
            id: "issue-1",
            description: "Bug found",
            status: "resolved",
            severity: "medium",
          },
          {
            id: "issue-2",
            description: "Typo fixed",
            status: "closed",
            severity: "low",
          },
        ],
      });

      signoffModel.createSignoff.mockResolvedValue({
        id: "signoff-456",
        checklistId: mockChecklistId,
        status: "ready",
      });

      const result = await signoffService.generateSignoffSummary(
        mockChecklistId,
        mockActorId,
      );

      expect(result.status).toBe("ready");
      expect(signoffModel.createSignoff).toHaveBeenCalled();
    });
  });

  describe("BR-001 Invalid Cases - Should Block Generation", () => {
    test("should reject when items are pending", async () => {
      checklistModel.findChecklistItems.mockResolvedValue([
        { id: "item-1", description: "Test login", status: "completed" },
        { id: "item-2", description: "Test logout", status: "pending" },
        { id: "item-3", description: "Test signup", status: "completed" },
      ]);

      pool.query.mockResolvedValue({ rows: [] });

      await expect(
        signoffService.generateSignoffSummary(mockChecklistId, mockActorId),
      ).rejects.toThrow(ConflictError);

      await expect(
        signoffService.generateSignoffSummary(mockChecklistId, mockActorId),
      ).rejects.toThrow(/not completed/);

      // Gemini should never be called
      expect(signoffModel.createSignoff).not.toHaveBeenCalled();
    });

    test("should reject when items are in_progress", async () => {
      checklistModel.findChecklistItems.mockResolvedValue([
        { id: "item-1", description: "Test feature", status: "in_progress" },
      ]);

      pool.query.mockResolvedValue({ rows: [] });

      await expect(
        signoffService.generateSignoffSummary(mockChecklistId, mockActorId),
      ).rejects.toThrow(ConflictError);

      expect(signoffModel.createSignoff).not.toHaveBeenCalled();
    });

    test("should reject when items are blocked (BR-001: blocked = not complete)", async () => {
      checklistModel.findChecklistItems.mockResolvedValue([
        { id: "item-1", description: "Test payment", status: "completed" },
        { id: "item-2", description: "Test refund", status: "blocked" },
      ]);

      pool.query.mockResolvedValue({ rows: [] });

      await expect(
        signoffService.generateSignoffSummary(mockChecklistId, mockActorId),
      ).rejects.toThrow(ConflictError);

      await expect(
        signoffService.generateSignoffSummary(mockChecklistId, mockActorId),
      ).rejects.toThrow(/blocked/);

      expect(signoffModel.createSignoff).not.toHaveBeenCalled();
    });

    test("should reject when items are issue_raised", async () => {
      checklistModel.findChecklistItems.mockResolvedValue([
        { id: "item-1", description: "Test checkout", status: "completed" },
        { id: "item-2", description: "Test cart", status: "issue_raised" },
      ]);

      pool.query.mockResolvedValue({ rows: [] });

      await expect(
        signoffService.generateSignoffSummary(mockChecklistId, mockActorId),
      ).rejects.toThrow(ConflictError);

      expect(signoffModel.createSignoff).not.toHaveBeenCalled();
    });

    test("should reject when issues are open", async () => {
      checklistModel.findChecklistItems.mockResolvedValue([
        { id: "item-1", description: "Test feature", status: "completed" },
      ]);

      pool.query.mockResolvedValue({
        rows: [
          {
            id: "issue-1",
            description: "Critical bug found",
            status: "open",
            severity: "critical",
          },
        ],
      });

      await expect(
        signoffService.generateSignoffSummary(mockChecklistId, mockActorId),
      ).rejects.toThrow(ConflictError);

      await expect(
        signoffService.generateSignoffSummary(mockChecklistId, mockActorId),
      ).rejects.toThrow(/open or assigned/);

      expect(signoffModel.createSignoff).not.toHaveBeenCalled();
    });

    test("should reject when issues are assigned", async () => {
      checklistModel.findChecklistItems.mockResolvedValue([
        { id: "item-1", description: "Test feature", status: "completed" },
      ]);

      pool.query.mockResolvedValue({
        rows: [
          {
            id: "issue-1",
            description: "Bug assigned to dev",
            status: "assigned",
            severity: "high",
          },
        ],
      });

      await expect(
        signoffService.generateSignoffSummary(mockChecklistId, mockActorId),
      ).rejects.toThrow(ConflictError);

      expect(signoffModel.createSignoff).not.toHaveBeenCalled();
    });

    test("should reject when mixed issues (some open, some resolved)", async () => {
      checklistModel.findChecklistItems.mockResolvedValue([
        { id: "item-1", description: "Test feature", status: "completed" },
      ]);

      pool.query.mockResolvedValue({
        rows: [
          {
            id: "issue-1",
            description: "Fixed bug",
            status: "resolved",
            severity: "low",
          },
          {
            id: "issue-2",
            description: "Pending bug",
            status: "open",
            severity: "medium",
          },
        ],
      });

      await expect(
        signoffService.generateSignoffSummary(mockChecklistId, mockActorId),
      ).rejects.toThrow(ConflictError);

      expect(signoffModel.createSignoff).not.toHaveBeenCalled();
    });

    test("should reject with comprehensive error when multiple conditions fail", async () => {
      checklistModel.findChecklistItems.mockResolvedValue([
        { id: "item-1", description: "Feature A", status: "completed" },
        { id: "item-2", description: "Feature B", status: "pending" },
        { id: "item-3", description: "Feature C", status: "blocked" },
      ]);

      pool.query.mockResolvedValue({
        rows: [
          {
            id: "issue-1",
            description: "Open issue",
            status: "open",
            severity: "high",
          },
        ],
      });

      await expect(
        signoffService.generateSignoffSummary(mockChecklistId, mockActorId),
      ).rejects.toThrow(ConflictError);

      // Should contain details about BOTH incomplete items AND open issues
      await expect(
        signoffService.generateSignoffSummary(mockChecklistId, mockActorId),
      ).rejects.toThrow(/not completed.*issue.*open or assigned/s);

      expect(signoffModel.createSignoff).not.toHaveBeenCalled();
    });

    test("should return detailed validation statistics on failure", async () => {
      checklistModel.findChecklistItems.mockResolvedValue([
        { id: "item-1", description: "Feature A", status: "completed" },
        { id: "item-2", description: "Feature B", status: "in_progress" },
      ]);

      pool.query.mockResolvedValue({ rows: [] });

      try {
        await signoffService.generateSignoffSummary(
          mockChecklistId,
          mockActorId,
        );
        fail("Should have thrown ConflictError");
      } catch (error) {
        expect(error).toBeInstanceOf(ConflictError);
        expect(error.details).toBeDefined();
        expect(error.details.completionStats).toMatchObject({
          total: 2,
          completed: 1,
          notCompleted: 1,
        });
        expect(error.details.completionStats.notCompletedItems).toHaveLength(1);
      }
    });
  });
});

describe("BR-002: Business Owner Approval Gate (Prompt 15)", () => {
  const mockSignoffId = "signoff-123";
  const mockBusinessOwnerId = "bo-456";
  const mockPmBaId = "pm-789";
  const mockAdminId = "admin-012";

  beforeEach(() => {
    jest.clearAllMocks();

    // Default signoff mock
    signoffModel.findSignoffById.mockResolvedValue({
      id: mockSignoffId,
      checklistId: "checklist-123",
      status: "ready",
      summaryText: "Test summary",
      checklist: {
        releaseName: "Release 1.0",
      },
    });

    signoffModel.updateSignoff.mockImplementation((id, fields) => {
      return Promise.resolve({
        id,
        ...fields,
      });
    });

    checklistModel.updateChecklist.mockResolvedValue({});

    // A3: approval re-checks readiness — checklist complete, no open issues
    checklistModel.findChecklistItems.mockResolvedValue([{ id: "item-1", status: "completed" }]);
    pool.query.mockResolvedValue({ rows: [] });
  });

  describe("BR-002 Valid Cases - business_owner Role", () => {
    test("should allow business_owner to approve sign-off", async () => {
      const result = await signoffService.approveOrRejectSignoff(
        mockSignoffId,
        { decision: "approved" },
        mockBusinessOwnerId,
        "business_owner",
      );

      expect(result.status).toBe("approved");
      expect(result.decidedBy).toBe(mockBusinessOwnerId);
      expect(result.decidedAt).toBeDefined();
      expect(signoffModel.updateSignoff).toHaveBeenCalled();
    });

    test("should allow business_owner to reject sign-off with reason", async () => {
      const rejectionReason = "Needs more testing on edge cases";

      const result = await signoffService.approveOrRejectSignoff(
        mockSignoffId,
        { decision: "rejected", rejectionReason },
        mockBusinessOwnerId,
        "business_owner",
      );

      expect(result.status).toBe("rejected");
      expect(result.decidedBy).toBe(mockBusinessOwnerId);
      expect(result.rejectionReason).toBe(rejectionReason);
      expect(signoffModel.updateSignoff).toHaveBeenCalled();
    });

    test("should rollback checklist status to active on rejection", async () => {
      await signoffService.approveOrRejectSignoff(
        mockSignoffId,
        {
          decision: "rejected",
          rejectionReason: "Found additional issues",
        },
        mockBusinessOwnerId,
        "business_owner",
      );

      // Checklist should be rolled back to 'active' for rework
      expect(checklistModel.updateChecklist).toHaveBeenCalledWith(
        "checklist-123",
        { status: "active" },
      );
    });

    test("approval archives (locks) the checklist instead of rolling it back", async () => {
      await signoffService.approveOrRejectSignoff(
        mockSignoffId,
        { decision: "approved" },
        mockBusinessOwnerId,
        "business_owner",
      );

      // A5: approval locks the checklist; it is never rolled back to active
      expect(checklistModel.updateChecklist).toHaveBeenCalledWith("checklist-123", { status: "archived" });
      expect(checklistModel.updateChecklist).not.toHaveBeenCalledWith("checklist-123", { status: "active" });
    });
  });

  describe("BR-002 Invalid Cases - Non-business_owner Roles", () => {
    test("should reject pm_ba from approving sign-off (NO admin override)", async () => {
      await expect(
        signoffService.approveOrRejectSignoff(
          mockSignoffId,
          { decision: "approved" },
          mockPmBaId,
          "pm_ba",
        ),
      ).rejects.toThrow(BadRequestError);

      await expect(
        signoffService.approveOrRejectSignoff(
          mockSignoffId,
          { decision: "approved" },
          mockPmBaId,
          "pm_ba",
        ),
      ).rejects.toThrow(/Only business_owner role can approve or reject/);

      expect(signoffModel.updateSignoff).not.toHaveBeenCalled();
    });

    test("should reject admin from approving sign-off (NO admin override)", async () => {
      await expect(
        signoffService.approveOrRejectSignoff(
          mockSignoffId,
          { decision: "approved" },
          mockAdminId,
          "admin",
        ),
      ).rejects.toThrow(BadRequestError);

      await expect(
        signoffService.approveOrRejectSignoff(
          mockSignoffId,
          { decision: "approved" },
          mockAdminId,
          "admin",
        ),
      ).rejects.toThrow(/Only business_owner role/);

      expect(signoffModel.updateSignoff).not.toHaveBeenCalled();
    });

    test("should reject business_user from approving sign-off", async () => {
      await expect(
        signoffService.approveOrRejectSignoff(
          mockSignoffId,
          { decision: "approved" },
          "user-123",
          "business_user",
        ),
      ).rejects.toThrow(BadRequestError);

      expect(signoffModel.updateSignoff).not.toHaveBeenCalled();
    });
  });

  describe("Rejection Reason Validation", () => {
    test("should require rejection reason when rejecting", async () => {
      await expect(
        signoffService.approveOrRejectSignoff(
          mockSignoffId,
          { decision: "rejected" }, // Missing rejectionReason
          mockBusinessOwnerId,
          "business_owner",
        ),
      ).rejects.toThrow(BadRequestError);

      await expect(
        signoffService.approveOrRejectSignoff(
          mockSignoffId,
          { decision: "rejected" },
          mockBusinessOwnerId,
          "business_owner",
        ),
      ).rejects.toThrow(/Rejection reason is required/);

      expect(signoffModel.updateSignoff).not.toHaveBeenCalled();
    });

    test("should reject empty rejection reason", async () => {
      await expect(
        signoffService.approveOrRejectSignoff(
          mockSignoffId,
          { decision: "rejected", rejectionReason: "   " }, // Whitespace only
          mockBusinessOwnerId,
          "business_owner",
        ),
      ).rejects.toThrow(BadRequestError);

      expect(signoffModel.updateSignoff).not.toHaveBeenCalled();
    });

    test("should not require rejection reason when approving", async () => {
      const result = await signoffService.approveOrRejectSignoff(
        mockSignoffId,
        { decision: "approved" }, // No rejectionReason needed
        mockBusinessOwnerId,
        "business_owner",
      );

      expect(result.status).toBe("approved");
      expect(signoffModel.updateSignoff).toHaveBeenCalled();
    });
  });

  describe("Status Preconditions", () => {
    test("should only allow decisions on ready signoffs", async () => {
      signoffModel.findSignoffById.mockResolvedValue({
        id: mockSignoffId,
        checklistId: "checklist-123",
        status: "approved", // Already decided
      });

      await expect(
        signoffService.approveOrRejectSignoff(
          mockSignoffId,
          { decision: "approved" },
          mockBusinessOwnerId,
          "business_owner",
        ),
      ).rejects.toThrow(ConflictError);

      await expect(
        signoffService.approveOrRejectSignoff(
          mockSignoffId,
          { decision: "approved" },
          mockBusinessOwnerId,
          "business_owner",
        ),
      ).rejects.toThrow(/Only 'ready' signoffs can be decided/);

      expect(signoffModel.updateSignoff).not.toHaveBeenCalled();
    });

    test("should reject if signoff does not exist", async () => {
      signoffModel.findSignoffById.mockResolvedValue(null);

      await expect(
        signoffService.approveOrRejectSignoff(
          "nonexistent-id",
          { decision: "approved" },
          mockBusinessOwnerId,
          "business_owner",
        ),
      ).rejects.toThrow(NotFoundError);

      expect(signoffModel.updateSignoff).not.toHaveBeenCalled();
    });
  });
});
