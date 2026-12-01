import { describe, it, expect } from "vitest";
import { apiErrorMessage } from "../utils/apiError";

describe("apiErrorMessage", () => {
  it("shows the field messages instead of the generic validation text", () => {
    const body = {
      success: false,
      error: {
        message: "Validation failed",
        code: "VALIDATION_ERROR",
        details: [{ field: "description", message: "Issue description must be at least 10 characters" }],
      },
    };
    expect(apiErrorMessage(body, "Bad Request")).toBe("Issue description must be at least 10 characters");
  });

  it("joins several field messages", () => {
    const body = {
      error: {
        message: "Validation failed",
        details: [
          { field: "description", message: "Issue description is required" },
          { field: "severity", message: "Severity must be one of: low, medium, high, critical" },
        ],
      },
    };
    expect(apiErrorMessage(body, "Bad Request")).toBe(
      "Issue description is required. Severity must be one of: low, medium, high, critical"
    );
  });

  it("uses the error message when there are no details", () => {
    expect(apiErrorMessage({ error: { message: "Checklist not found" } }, "Not Found")).toBe("Checklist not found");
  });

  it("falls back to a top-level message, then the status text", () => {
    expect(apiErrorMessage({ message: "Too many requests" }, "Too Many Requests")).toBe("Too many requests");
    expect(apiErrorMessage({}, "Bad Gateway")).toBe("API error: Bad Gateway");
    expect(apiErrorMessage(null, "Bad Gateway")).toBe("API error: Bad Gateway");
  });

  it("ignores malformed details", () => {
    const body = { error: { message: "Validation failed", details: [{ field: "x" }, "oops"] } };
    expect(apiErrorMessage(body, "Bad Request")).toBe("Validation failed");
  });
});
