import { type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  /** Shown above the title, e.g. "Good morning". */
  greeting?: string;
  /** Optional role or context pill shown inline with the greeting. */
  badge?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function PageHeader({ title, description, greeting, badge, action, className }: PageHeaderProps) {
  return (
    <div className={cn("flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-l-[3px] border-l-primary pl-4 py-0.5", className)}>
      <div className="min-w-0">
        {(greeting || badge) && (
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            {greeting && <p className="text-sm text-muted-foreground">{greeting}</p>}
            {badge}
          </div>
        )}
        <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
        {description && <p className="mt-1.5 max-w-prose text-sm text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}
