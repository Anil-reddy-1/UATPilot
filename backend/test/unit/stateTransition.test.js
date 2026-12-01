/**
 * Unit Tests for State Transition Logic (Prompt 10)
 * Tests the checklist item status state machine validation
 *
 * CRITICAL: State machine prevents illegal transitions that would
 * violate business rules and audit trail integrity
 */

// Mock dependencies before requiring modules so mocks are applied
jest.mock("../../src/models/checklistModel");
// Sign-off lock and project membership are covered by integration tests
jest.mock("../../src/services/checklistLock", () => ({
  assertChecklistEditable: async () => {},
  cancelSignoff: async () => null,
}));
jest.mock("../../src/models/auditLogModel");
jest.mock("../../src/services/redisService", () => ({
  scheduleReminder: jest.fn().mockResolvedValue(undefined),
  cancelReminder: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("../../src/utils/logger", () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
}));

const checklistService = require("../../src/services/checklistService");
const checklistModel = require("../../src/models/checklistModel");
const auditLogModel = require("../../src/models/auditLogModel");
const { BadRequestError, NotFoundError } = require("../../src/utils/error");

describe("State Transition Validation (Prompt 10)", () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // Setup default audit log mock
    auditLogModel.createAuditLog = jest.fn().mockResolvedValue({
      id: "audit-123",
    });
  });

  describe("Valid State Transitions", () => {
    const validTransitions = [
      // From pending
      { from: "pending", to: "in_progress", desc: "start work" },
      {
        from: "pending",
        to: "blocked",
        desc: "encounter blocker before starting",
      },

      // From in_progress
      { from: "in_progress", to: "completed", desc: "finish work" },
      {
        from: "in_progress",
        to: "blocked",
        desc: "encounter blocker during work",
      },
      { from: "in_progress", to: "pending", desc: "pause work" },

      // From completed
      { from: "completed", to: "pending", desc: "reopen completed item" },

      // From blocked
      { from: "blocked", to: "pending", desc: "unblock and reset" },
      { from: "blocked", to: "in_progress", desc: "unblock and resume work" },

      // From issue_raised
      { from: "issue_raised", to: "pending", desc: "resolve issue and reset" },
      {
        from: "issue_raised",
        to: "in_progress",
        desc: "resolve issue and resume",
      },
    ];

    test.each(validTransitions)(
      "should allow transition from $from to $to ($desc)",
      async ({ from, to }) => {
        const itemId = "item-123";
        const userId = "user-456";

        // Mock existing item with current status
        checklistModel.findChecklistItemById.mockResolvedValue({
          id: itemId,
          checklistId: "checklist-789",
          description: "Test item",
          status: from,
          assignedTo: userId,
        });

        // Mock update
        checklistModel.updateChecklistItem.mockResolvedValue({
          id: itemId,
          status: to,
          completedAt: to === "completed" ? new Date() : null,
        });

        const user = { id: userId, role: "business_user" };
        const updateData = { status: to };

        const result = await checklistService.updateChecklistItemStatus(
          itemId,
          updateData,
          user,
        );

        expect(result.status).toBe(to);
        expect(checklistModel.updateChecklistItem).toHaveBeenCalled();
        expect(auditLogModel.createAuditLog).toHaveBeenCalledWith(
          expect.objectContaining({
            actorId: userId,
            action: "checklist_item.status_changed",
            metadata: expect.objectContaining({
              old_status: from,
              new_status: to,
            }),
          }),
        );
      },
    );

    test("should allow same-status transition (no-op)", async () => {
      const itemId = "item-123";
      const userId = "user-456";
      const status = "in_progress";

      checklistModel.findChecklistItemById.mockResolvedValue({
        id: itemId,
        status,
        assignedTo: userId,
      });

      checklistModel.updateChecklistItem.mockResolvedValue({
        id: itemId,
        status,
      });

      const user = { id: userId, role: "business_user" };
      const result = await checklistService.updateChecklistItemStatus(
        itemId,
        { status },
        user,
      );

      expect(result.status).toBe(status);
      expect(checklistModel.updateChecklistItem).toHaveBeenCalled();
    });
  });

  describe("Invalid State Transitions", () => {
    const invalidTransitions = [
      // From pending - invalid
      {
        from: "pending",
        to: "completed",
        reason: "cannot complete without starting",
      },
      {
        from: "pending",
        to: "issue_raised",
        reason: "cannot directly set issue_raised",
      },

      // From in_progress - invalid
      {
        from: "in_progress",
        to: "issue_raised",
        reason: "cannot directly set issue_raised",
      },

      // From completed - invalid
      {
        from: "completed",
        to: "in_progress",
        reason: "must reset to pending first",
      },
      {
        from: "completed",
        to: "blocked",
        reason: "cannot block completed item",
      },
      {
        from: "completed",
        to: "issue_raised",
        reason: "cannot directly set issue_raised",
      },

      // From blocked - invalid
      {
        from: "blocked",
        to: "completed",
        reason: "must unblock and complete properly",
      },
      {
        from: "blocked",
        to: "issue_raised",
        reason: "cannot directly set issue_raised",
      },
    ];

    test.each(invalidTransitions)(
      "should reject transition from $from to $to - $reason",
      async ({ from, to }) => {
        const itemId = "item-123";
        const userId = "user-456";

        checklistModel.findChecklistItemById.mockResolvedValue({
          id: itemId,
          status: from,
          assignedTo: userId,
        });

        const user = { id: userId, role: "business_user" };
        const updateData = { status: to };

        await expect(
          checklistService.updateChecklistItemStatus(itemId, updateData, user),
        ).rejects.toThrow(BadRequestError);

        // Should not call update or audit log if validation fails
        expect(checklistModel.updateChecklistItem).not.toHaveBeenCalled();
        expect(auditLogModel.createAuditLog).not.toHaveBeenCalled();
      },
    );

    test("should explicitly reject direct setting of issue_raised status", async () => {
      const itemId = "item-123";
      const userId = "user-456";

      checklistModel.findChecklistItemById.mockResolvedValue({
        id: itemId,
        status: "in_progress",
        assignedTo: userId,
      });

      const user = { id: userId, role: "business_user" };

      await expect(
        checklistService.updateChecklistItemStatus(
          itemId,
          { status: "issue_raised" },
          user,
        ),
      ).rejects.toThrow(/Cannot set status to 'issue_raised' directly/);

      expect(checklistModel.updateChecklistItem).not.toHaveBeenCalled();
    });
  });

  describe("Authorization Checks", () => {
    test("business_user can only update items assigned to them", async () => {
      const itemId = "item-123";
      const userId = "user-456";
      const otherUserId = "user-789";

      checklistModel.findChecklistItemById.mockResolvedValue({
        id: itemId,
        status: "in_progress",
        assignedTo: otherUserId, // Assigned to someone else
      });

      const user = { id: userId, role: "business_user" };

      await expect(
        checklistService.updateChecklistItemStatus(
          itemId,
          { status: "completed" },
          user,
        ),
      ).rejects.toThrow(/can only update checklist items assigned to them/);

      expect(checklistModel.updateChecklistItem).not.toHaveBeenCalled();
    });

    test("pm_ba can update any item (override)", async () => {
      const itemId = "item-123";
      const pmUserId = "pm-456";
      const assignedUserId = "user-789";

      checklistModel.findChecklistItemById.mockResolvedValue({
        id: itemId,
        status: "in_progress",
        assignedTo: assignedUserId,
      });

      checklistModel.updateChecklistItem.mockResolvedValue({
        id: itemId,
        status: "blocked",
      });

      const user = { id: pmUserId, role: "pm_ba" };

      const result = await checklistService.updateChecklistItemStatus(
        itemId,
        { status: "blocked" },
        user,
      );

      expect(result.status).toBe("blocked");
      expect(checklistModel.updateChecklistItem).toHaveBeenCalled();
    });

    test("admin can update any item (override)", async () => {
      const itemId = "item-123";
      const adminUserId = "admin-456";
      const assignedUserId = "user-789";

      checklistModel.findChecklistItemById.mockResolvedValue({
        id: itemId,
        status: "blocked",
        assignedTo: assignedUserId,
      });

      checklistModel.updateChecklistItem.mockResolvedValue({
        id: itemId,
        status: "in_progress",
      });

      const user = { id: adminUserId, role: "admin" };

      const result = await checklistService.updateChecklistItemStatus(
        itemId,
        { status: "in_progress" },
        user,
      );

      expect(result.status).toBe("in_progress");
      expect(checklistModel.updateChecklistItem).toHaveBeenCalled();
    });
  });

  describe("Timestamp Management", () => {
    test("should set completedAt timestamp when status becomes completed", async () => {
      const itemId = "item-123";
      const userId = "user-456";

      checklistModel.findChecklistItemById.mockResolvedValue({
        id: itemId,
        status: "in_progress",
        assignedTo: userId,
        completedAt: null,
      });

      checklistModel.updateChecklistItem.mockImplementation((id, fields) => {
        return Promise.resolve({
          id,
          ...fields,
        });
      });

      const user = { id: userId, role: "business_user" };

      await checklistService.updateChecklistItemStatus(
        itemId,
        { status: "completed" },
        user,
      );

      // Check that completedAt was included in the update
      expect(checklistModel.updateChecklistItem).toHaveBeenCalledWith(
        itemId,
        expect.objectContaining({
          status: "completed",
          completedAt: expect.any(Date),
        }),
      );
    });

    test("should clear completedAt when reopening from completed", async () => {
      const itemId = "item-123";
      const userId = "user-456";

      checklistModel.findChecklistItemById.mockResolvedValue({
        id: itemId,
        status: "completed",
        assignedTo: userId,
        completedAt: new Date("2024-01-15"),
      });

      checklistModel.updateChecklistItem.mockImplementation((id, fields) => {
        return Promise.resolve({
          id,
          ...fields,
        });
      });

      const user = { id: userId, role: "pm_ba" };

      await checklistService.updateChecklistItemStatus(
        itemId,
        { status: "pending" },
        user,
      );

      // Check that completedAt was cleared
      expect(checklistModel.updateChecklistItem).toHaveBeenCalledWith(
        itemId,
        expect.objectContaining({
          status: "pending",
          completedAt: null,
        }),
      );
    });
  });

  describe("Error Handling", () => {
    test("should throw NotFoundError if item does not exist", async () => {
      checklistModel.findChecklistItemById.mockResolvedValue(null);

      const user = { id: "user-456", role: "business_user" };

      await expect(
        checklistService.updateChecklistItemStatus(
          "nonexistent-item",
          { status: "completed" },
          user,
        ),
      ).rejects.toThrow(NotFoundError);

      expect(checklistModel.updateChecklistItem).not.toHaveBeenCalled();
    });
  });
});
