import { cn } from "@/lib/utils";
import { projectHue } from "@/lib/projectColor";

/** The small coloured square that identifies a project everywhere it appears. */
export function ProjectChip({ id, className }: { id: string | null | undefined; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2.5 shrink-0 rounded-[3px]", projectHue(id).chip, className)} />;
}

/** Project name with its chip, for tables, cards and meta lines. */
export function ProjectLabel({
  id,
  name,
  className,
}: {
  id: string | null | undefined;
  name: string | null | undefined;
  className?: string;
}) {
  if (!name) return null;
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <ProjectChip id={id} />
      <span className="truncate">{name}</span>
    </span>
  );
}
