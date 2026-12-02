import { type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { TONE_CLASSES, type Tone } from "@/lib/status";

interface StatCardProps {
  label: string;
  value: string | number;
  icon: LucideIcon;
  /** Colour of the icon tile. Defaults to the brand blue. */
  tone?: Tone | "brand";
  /** Legacy overrides; prefer `tone`. */
  iconColor?: string;
  iconBg?: string;
  /** One short line under the label, e.g. "3 due this week". */
  hint?: string;
  trend?: { value: number; direction: "up" | "down" };
  onClick?: () => void;
  selected?: boolean;
  className?: string;
}

/** Legacy iconColor strings → tone, so older call sites pick up the palette. */
function toneFromLegacy(iconColor?: string): Tone | "brand" | null {
  if (!iconColor) return null;
  if (/emerald|green/.test(iconColor)) return "success";
  if (/amber|yellow|orange/.test(iconColor)) return "warning";
  if (/rose|red/.test(iconColor)) return "danger";
  if (/violet|purple/.test(iconColor)) return "signoff";
  if (/blue|sky|cyan/.test(iconColor)) return "info";
  if (/slate|gray|muted/.test(iconColor)) return "neutral";
  return "brand";
}

export function StatCard({
  label,
  value,
  icon: Icon,
  tone,
  iconColor,
  iconBg,
  hint,
  trend,
  onClick,
  selected = false,
  className,
}: StatCardProps) {
  const t = tone ?? toneFromLegacy(iconColor) ?? "brand";
  const tile = t === "brand" ? "bg-accent text-primary" : TONE_CLASSES[t].soft;
  const Comp = onClick ? "button" : "div";

  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      aria-pressed={onClick ? selected : undefined}
      className={cn(
        "flex w-full items-start gap-4 rounded-xl border bg-card p-4 text-left shadow-xs transition-[border-color,box-shadow] duration-150",
        onClick && "cursor-pointer hover:border-foreground/15 hover:shadow-sm",
        selected && "border-primary ring-1 ring-primary",
        className
      )}
    >
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", iconBg && iconColor ? iconBg : tile)}>
        <Icon className={cn("size-5", iconBg && iconColor ? iconColor : undefined)} strokeWidth={2} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="tabular text-2xl font-semibold leading-none tracking-tight text-foreground">{value}</span>
          {trend && (
            <span className={cn("text-xs font-medium", trend.direction === "up" ? "text-emerald-600" : "text-rose-600")}>
              {trend.direction === "up" ? "+" : "−"}
              {Math.abs(trend.value)}%
            </span>
          )}
        </span>
        <span className="mt-1.5 block truncate text-sm text-muted-foreground">{label}</span>
        {hint && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{hint}</span>}
      </span>
    </Comp>
  );
}
