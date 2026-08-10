import { type LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface InfoCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  variant?: "default" | "info" | "warning" | "success";
  className?: string;
}

const variantStyles = {
  default: "bg-muted/30 border-dashed",
  info: "bg-blue-50 border-blue-200 dark:bg-blue-900/20 dark:border-blue-800",
  warning: "bg-amber-50 border-amber-200 dark:bg-amber-900/20 dark:border-amber-800",
  success: "bg-emerald-50 border-emerald-200 dark:bg-emerald-900/20 dark:border-emerald-800",
};

const iconStyles = {
  default: "text-muted-foreground",
  info: "text-blue-600 dark:text-blue-400",
  warning: "text-amber-600 dark:text-amber-400",
  success: "text-emerald-600 dark:text-emerald-400",
};

export function InfoCard({ 
  icon: Icon, 
  title, 
  description, 
  variant = "default",
  className 
}: InfoCardProps) {
  return (
    <Card className={cn(variantStyles[variant], className)}>
      <CardContent className="py-4">
        <div className="flex items-start gap-3">
          <Icon className={cn("h-5 w-5 mt-0.5 shrink-0", iconStyles[variant])} />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium mb-1">{title}</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {description}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
