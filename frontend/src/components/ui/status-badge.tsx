import { type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { statusInfo, TONE_CLASSES, type Tone } from "@/lib/status";

type Variant = "default" | "success" | "warning" | "error" | "info" | "neutral" | "signoff";

interface StatusBadgeProps {
  /** A status key (e.g. "in_progress") or a ready-made label. */
  status: string;
  icon?: LucideIcon;
  /** Overrides the tone derived from `status`. */
  variant?: Variant;
  className?: string;
}

const VARIANT_TONE: Record<Variant, Tone> = {
  default: "neutral",
  neutral: "neutral",
  success: "success",
  warning: "warning",
  error: "danger",
  info: "info",
  signoff: "signoff",
};

export function StatusBadge({ status, icon: Icon, variant, className }: StatusBadgeProps) {
  const info = statusInfo(status);
  const known = info.label !== "Unknown" && status in STATUS_KEYS;
  const tone = variant ? VARIANT_TONE[variant] : info.tone;
  const label = known ? info.label : status.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  const t = TONE_CLASSES[tone];

  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium ring-1 ring-inset",
        t.pill,
        className
      )}
    >
      {Icon ? <Icon className="size-3" aria-hidden /> : <span className={cn("size-1.5 rounded-full", t.dot)} aria-hidden />}
      {label}
    </span>
  );
}

// Keys statusInfo knows, so raw status values render with their product label.
const STATUS_KEYS: Record<string, true> = Object.fromEntries(
  [
    "pending", "in_progress", "completed", "blocked", "issue_raised", "open", "assigned", "resolved", "closed",
    "draft", "ready", "approved", "rejected", "active", "archived", "uploaded", "processing", "processed",
    "failed", "low", "medium", "high", "critical", "success", "sync_pending", "deleted", "connected",
    "disconnected", "checking", "inactive",
  ].map((k) => [k, true])
);

// Preset status configurations kept for existing callers.
export const statusVariants = {
  pending: { variant: "neutral" as const },
  in_progress: { variant: "info" as const },
  completed: { variant: "success" as const },
  blocked: { variant: "warning" as const },
  issue_raised: { variant: "error" as const },
  active: { variant: "info" as const },
  inactive: { variant: "neutral" as const },
  draft: { variant: "neutral" as const },
  archived: { variant: "neutral" as const },
  low: { variant: "neutral" as const },
  medium: { variant: "info" as const },
  high: { variant: "warning" as const },
  critical: { variant: "error" as const },
  connected: { variant: "success" as const },
  disconnected: { variant: "error" as const },
  checking: { variant: "neutral" as const },
  success: { variant: "success" as const },
  failed: { variant: "error" as const },
  sync_pending: { variant: "warning" as const },
  deleted: { variant: "warning" as const },
};
