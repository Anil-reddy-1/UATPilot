/**
 * Message to show for a caught error. `catch` gives `unknown`; API calls throw
 * `Error`s whose message is already human-readable (see utils/apiError.ts).
 */
export function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string" && err) return err;
  return fallback;
}
