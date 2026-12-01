/**
 * Turn an API error response body into a message a person can act on.
 *
 * Validation failures come back as { error: { message: "Validation failed", details: [{ field, message }] } }.
 * The generic message says nothing useful, so the field messages are shown instead when present.
 */
export function apiErrorMessage(body: unknown, statusText: string): string {
  const data = (body && typeof body === "object" ? body : {}) as {
    message?: unknown;
    error?: { message?: unknown; details?: unknown };
  };

  const details = Array.isArray(data.error?.details) ? data.error.details : [];
  const fieldMessages = details
    .map((d) => (d && typeof d === "object" ? (d as { message?: unknown }).message : undefined))
    .filter((m): m is string => typeof m === "string" && m.trim() !== "");

  if (fieldMessages.length > 0) return fieldMessages.join(". ");
  if (typeof data.error?.message === "string" && data.error.message) return data.error.message;
  if (typeof data.message === "string" && data.message) return data.message;
  return `API error: ${statusText}`;
}
