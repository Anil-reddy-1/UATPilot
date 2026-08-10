import { type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: string;
  description?: string;
  greeting?: string;
  action?: ReactNode;
  className?: string;
}

export function PageHeader({ 
  title, 
  description, 
  greeting,
  action,
  className 
}: PageHeaderProps) {
  return (
    <div className={cn("space-y-1", className)}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          {greeting && (
            <p className="text-sm text-muted-foreground mb-1">
              {greeting}
            </p>
          )}
          <h1 className="text-3xl font-bold tracking-tight truncate">
            {title}
          </h1>
          {description && (
            <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
              {description}
            </p>
          )}
        </div>
        {action && (
          <div className="flex-shrink-0">
            {action}
          </div>
        )}
      </div>
    </div>
  );
}
