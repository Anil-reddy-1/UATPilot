import { cn } from "@/lib/utils";
import { statusInfo, TEST_STATUS_ORDER, TONE_CLASSES } from "@/lib/status";

export type StatusCounts = Partial<Record<(typeof TEST_STATUS_ORDER)[number], number>>;

/**
 * The app's progress bar: one coloured segment per test status, so a glance
 * shows not just how far a release is but what is holding it back.
 */
export function SegmentedBar({
  counts,
  className,
  showLegend = false,
}: {
  counts: StatusCounts;
  className?: string;
  showLegend?: boolean;
}) {
  const total = TEST_STATUS_ORDER.reduce((n, s) => n + (counts[s] ?? 0), 0);
  const parts = TEST_STATUS_ORDER.map((s) => ({ s, n: counts[s] ?? 0, info: statusInfo(s) })).filter((p) => p.n > 0);
  const summary = parts.map((p) => `${p.n} ${p.info.label.toLowerCase()}`).join(", ");

  return (
    <div className={cn("space-y-2", className)}>
      <div
        role="img"
        aria-label={total ? `${total} tests: ${summary}` : "No tests yet"}
        className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700/60"
      >
        {parts.map((p) => (
          <span
            key={p.s}
            className={cn("h-full first:rounded-l-full last:rounded-r-full", TONE_CLASSES[p.info.tone].bar)}
            style={{ width: `${(p.n / total) * 100}%` }}
          />
        ))}
      </div>
      {showLegend && total > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {parts.map((p) => (
            <li key={p.s} className="inline-flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", TONE_CLASSES[p.info.tone].dot)} />
              <span className="tabular text-foreground font-medium">{p.n}</span> {p.info.label.toLowerCase()}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
