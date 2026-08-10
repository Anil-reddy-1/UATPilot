import { type LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: string | number;
  icon: LucideIcon;
  iconColor?: string;
  iconBg?: string;
  trend?: {
    value: number;
    direction: "up" | "down";
  };
  onClick?: () => void;
  selected?: boolean;
  className?: string;
}

export function StatCard({
  label,
  value,
  icon: Icon,
  iconColor = "text-primary",
  iconBg = "bg-primary/10",
  trend,
  onClick,
  selected = false,
  className,
}: StatCardProps) {
  return (
    <Card
      className={cn(
        "stat-card-accent transition-all duration-200",
        onClick && "cursor-pointer hover:shadow-md hover:-translate-y-0.5",
        selected && "ring-2 ring-primary shadow-md",
        className
      )}
      onClick={onClick}
    >
      <CardContent className="pt-5 pb-5">
        <div className="flex items-center justify-between">
          <div className="flex-1 min-w-0">
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide mb-1">
              {label}
            </p>
            <div className="flex items-baseline gap-2">
              <p className="text-2xl font-bold truncate">
                {value}
              </p>
              {trend && (
                <span
                  className={cn(
                    "text-xs font-medium",
                    trend.direction === "up" ? "text-emerald-600" : "text-rose-600"
                  )}
                >
                  {trend.direction === "up" ? "↑" : "↓"} {Math.abs(trend.value)}%
                </span>
              )}
            </div>
          </div>
          <div className={cn(
            "h-11 w-11 rounded-lg flex items-center justify-center shrink-0",
            iconBg
          )}>
            <Icon className={cn("h-5 w-5", iconColor)} strokeWidth={2} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
