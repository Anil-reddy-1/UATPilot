import { describe, it, expect } from "vitest";
import { equivalentPathForRole, checklistPathForRole } from "../lib/access";

describe("equivalentPathForRole", () => {
  it("sends each role to its own sign-off view", () => {
    expect(equivalentPathForRole("/dashboard/business-owner/signoff/s1", "pm_ba")).toBe("/dashboard/pm-ba/signoff/s1");
    expect(equivalentPathForRole("/dashboard/pm-ba/signoff/s1", "business_owner")).toBe("/dashboard/business-owner/signoff/s1");
    expect(equivalentPathForRole("/dashboard/pm-ba/signoffs", "business_owner")).toBe("/dashboard/business-owner/signoffs");
  });

  it("sends testers from a checklist review to their tasks", () => {
    expect(equivalentPathForRole("/checklist/c1/review", "business_user")).toBe("/dashboard/business-user?checklist=c1");
    expect(equivalentPathForRole("/checklist/c1/review", "business_owner")).toBe("/dashboard/business-owner");
  });

  it("falls back to the user's own dashboard for another role's dashboard pages", () => {
    expect(equivalentPathForRole("/dashboard/pm-ba", "admin")).toBe("/dashboard/admin");
    expect(equivalentPathForRole("/dashboard/pm-ba/progress", "business_user")).toBe("/dashboard/business-user");
    expect(equivalentPathForRole("/dashboard/business-user/notifications", "pm_ba")).toBe("/notifications");
  });

  it("denies admin tools outright", () => {
    expect(equivalentPathForRole("/dashboard/admin/integrations", "pm_ba")).toBeNull();
    expect(equivalentPathForRole("/dashboard/admin", "business_user")).toBeNull();
  });
});

describe("checklistPathForRole", () => {
  it("hides the checklist link from business owners", () => {
    expect(checklistPathForRole("business_owner", "c1")).toBeNull();
    expect(checklistPathForRole("pm_ba", "c1")).toBe("/checklist/c1/review");
  });
});
