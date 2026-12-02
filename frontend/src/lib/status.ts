/**
 * One status palette for the whole app. Every status in the product maps to a
 * tone, and every tone has a fixed set of classes, so "blocked" looks the same
 * on a dashboard, in a table and in the audit log.
 */

export type Tone = "success" | "info" | "warning" | "danger" | "neutral" | "signoff";

export const TONE_CLASSES: Record<Tone, { pill: string; dot: string; bar: string; soft: string; text: string }> = {
  success: {
    pill: "bg-emerald-50 text-emerald-700 ring-emerald-600/15 dark:bg-emerald-500/15 dark:text-emerald-300",
    dot: "bg-emerald-500",
    bar: "bg-emerald-500",
    soft: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
    text: "text-emerald-700 dark:text-emerald-300",
  },
  info: {
    pill: "bg-blue-50 text-blue-700 ring-blue-600/15 dark:bg-blue-500/15 dark:text-blue-300",
    dot: "bg-blue-500",
    bar: "bg-blue-500",
    soft: "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300",
    text: "text-blue-700 dark:text-blue-300",
  },
  warning: {
    pill: "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-500/15 dark:text-amber-300",
    dot: "bg-amber-500",
    bar: "bg-amber-400",
    soft: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
    text: "text-amber-700 dark:text-amber-300",
  },
  danger: {
    pill: "bg-rose-50 text-rose-700 ring-rose-600/15 dark:bg-rose-500/15 dark:text-rose-300",
    dot: "bg-rose-500",
    bar: "bg-rose-500",
    soft: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
    text: "text-rose-700 dark:text-rose-300",
  },
  neutral: {
    pill: "bg-slate-100 text-slate-700 ring-slate-500/15 dark:bg-slate-500/20 dark:text-slate-300",
    dot: "bg-slate-400",
    bar: "bg-slate-300 dark:bg-slate-500",
    soft: "bg-slate-100 text-slate-600 dark:bg-slate-500/20 dark:text-slate-300",
    text: "text-slate-600 dark:text-slate-300",
  },
  signoff: {
    pill: "bg-violet-50 text-violet-700 ring-violet-600/15 dark:bg-violet-500/15 dark:text-violet-300",
    dot: "bg-violet-500",
    bar: "bg-violet-500",
    soft: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
    text: "text-violet-700 dark:text-violet-300",
  },
};

/** Status value (from any entity) → tone and human label. */
const STATUS: Record<string, { tone: Tone; label: string }> = {
  // Tests (checklist items)
  pending: { tone: "neutral", label: "Not started" },
  in_progress: { tone: "info", label: "In progress" },
  completed: { tone: "success", label: "Passed" },
  blocked: { tone: "warning", label: "Blocked" },
  issue_raised: { tone: "danger", label: "Issue raised" },
  // Issues
  open: { tone: "danger", label: "Open" },
  assigned: { tone: "info", label: "Assigned" },
  resolved: { tone: "success", label: "Resolved" },
  closed: { tone: "neutral", label: "Closed" },
  // Sign-offs
  draft: { tone: "neutral", label: "Draft" },
  ready: { tone: "signoff", label: "Awaiting sign-off" },
  approved: { tone: "success", label: "Approved" },
  rejected: { tone: "danger", label: "Rejected" },
  // Checklists / BRDs
  active: { tone: "info", label: "Active" },
  archived: { tone: "neutral", label: "Archived" },
  uploaded: { tone: "info", label: "Uploaded" },
  processing: { tone: "info", label: "Processing" },
  processed: { tone: "success", label: "Processed" },
  failed: { tone: "danger", label: "Failed" },
  // Severity
  low: { tone: "neutral", label: "Low" },
  medium: { tone: "info", label: "Medium" },
  high: { tone: "warning", label: "High" },
  critical: { tone: "danger", label: "Critical" },
  // Sync / connection
  success: { tone: "success", label: "Synced" },
  sync_pending: { tone: "warning", label: "Waiting to sync" },
  deleted: { tone: "warning", label: "Deleted in Jira" },
  connected: { tone: "success", label: "Connected" },
  disconnected: { tone: "danger", label: "Disconnected" },
  checking: { tone: "neutral", label: "Checking" },
  inactive: { tone: "neutral", label: "Inactive" },
};

export function statusInfo(status: string | null | undefined): { tone: Tone; label: string } {
  if (!status) return { tone: "neutral", label: "Unknown" };
  const hit = STATUS[status];
  if (hit) return hit;
  const spaced = status.replace(/_/g, " ");
  return { tone: "neutral", label: spaced.charAt(0).toUpperCase() + spaced.slice(1) };
}

/** Order used by segmented progress bars: done first, untouched last. */
export const TEST_STATUS_ORDER = ["completed", "in_progress", "blocked", "issue_raised", "pending"] as const;
