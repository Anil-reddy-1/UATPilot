import { useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/utils/api";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Notice } from "@/components/ui/notice";
import type { ProjectSummary } from "@/types/project";
import { errorMessage } from "@/lib/errors";
import { ProjectLabel } from "@/components/ui/project-chip";

/**
 * Move a BRD (with its checklist, issues and sign-offs) to another project the
 * user manages. Testers who aren't members there lose those items.
 */
export function MoveBrdDialog({
  brd,
  projects,
  currentProjectId,
  open,
  onOpenChange,
  onMoved,
}: {
  brd: { id: string; title: string } | null;
  projects: ProjectSummary[];
  currentProjectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMoved: (unassignedCount: number) => void;
}) {
  const [target, setTarget] = useState("");
  const [moving, setMoving] = useState(false);
  const [error, setError] = useState("");
  const options = projects.filter((p) => p.id !== currentProjectId);

  const move = async () => {
    if (!brd || !target) return;
    setMoving(true);
    setError("");
    try {
      const res = await api.moveBrd(brd.id, target);
      onMoved(res.data?.unassignedItemIds?.length ?? 0);
      setTarget("");
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err, "Couldn't move this BRD."));
    } finally {
      setMoving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Move “{brd?.title}”</DialogTitle>
          <DialogDescription>
            Its checklist, issues and sign-offs move with it. Items assigned to testers who aren't members of the new project become unassigned.
          </DialogDescription>
        </DialogHeader>
        {error && <Notice tone="error">{error}</Notice>}
        <Select value={target} onValueChange={setTarget}>
          <SelectTrigger aria-label="Destination project">
            <SelectValue placeholder={options.length ? "Choose a project" : "You don't manage any other project"} />
          </SelectTrigger>
          <SelectContent>
            {options.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                <ProjectLabel id={p.id} name={p.name} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={move} disabled={!target || moving}>
            {moving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Move BRD
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
