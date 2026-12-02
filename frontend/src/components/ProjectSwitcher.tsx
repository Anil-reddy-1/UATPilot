import { FolderKanban } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useProjectFilter } from "@/context/ProjectFilterContext";
import { ProjectChip } from "@/components/ui/project-chip";

const ALL = "__all__";

/**
 * Narrows dashboards to one client project. The choice is remembered per browser.
 */
export function ProjectSwitcher() {
  const { projects, selectedProjectId, setSelectedProjectId } = useProjectFilter();
  if (projects.length < 2) return null;

  return (
    <Select
      value={selectedProjectId ?? ALL}
      onValueChange={(v) => setSelectedProjectId(v === ALL ? null : v)}
    >
      <SelectTrigger className="h-8 w-[220px] bg-card text-sm shadow-xs" aria-label="Filter dashboards by project">
        <FolderKanban className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
        <SelectValue placeholder="All projects" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>All projects</SelectItem>
        {projects.map((p) => (
          <SelectItem key={p.id} value={p.id}>
            <span className="inline-flex items-center gap-2">
              <ProjectChip id={p.id} />
              {p.name}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
