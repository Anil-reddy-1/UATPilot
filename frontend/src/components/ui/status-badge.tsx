import { type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface StatusBadgeProps {
  status: string;
  icon?: LucideIcon;
  variant?: "default" | "success" | "warning" | "error" | "info" | "neutral";
  className?: string;
}

const variantStyles = {
  default: "bg-secondary text-secondary-foreground border-secondary",
  success: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800",
  warning: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800",
  error: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800",
  info: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800",
  neutral: "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900/30 dark:text-slate-300 dark:border-slate-800",
};

export function StatusBadge({ 
  status, 
  icon: Icon, 
  variant = "default",
  className 
}: StatusBadgeProps) {
  return (
    <Badge 
      variant="outline" 
      className={cn(
        "inline-flex items-center gap-1.5 font-medium",
        variantStyles[variant],
        className
      )}
    >
      {Icon && <Icon className="h-3 w-3" />}
      <span className="capitalize">{status.replace(/_/g, " ")}</span>
    </Badge>
  );
}

// Preset status configurations for common use cases
export const statusVariants = {
  // Checklist item statuses
  pending: { variant: "neutral" as const },
  in_progress: { variant: "info" as const },
  completed: { variant: "success" as const },
  blocked: { variant: "warning" as const },
  issue_raised: { variant: "error" as const },
  
  // General statuses
  active: { variant: "success" as const },
  inactive: { variant: "neutral" as const },
  draft: { variant: "neutral" as const },
  archived: { variant: "neutral" as const },
  
  // Issue severities
  low: { variant: "neutral" as const },
  medium: { variant: "info" as const },
  high: { variant: "warning" as const },
  critical: { variant: "error" as const },
  
  // Connection statuses
  connected: { variant: "success" as const },
  disconnected: { variant: "error" as const },
  checking: { variant: "neutral" as const },
  
  // Sync statuses
  success: { variant: "success" as const },
  failed: { variant: "error" as const },
  sync_pending: { variant: "warning" as const },
  deleted: { variant: "warning" as const }, // Jira ticket deleted; issue still open
};
