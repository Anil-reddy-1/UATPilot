import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, FolderKanban, Loader2, MessagesSquare, Plus } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useProjectFilter } from "@/context/ProjectFilterContext";
import { useChatUnread, badgeLabel } from "@/context/ChatUnreadContext";
import { api } from "@/utils/api";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";
import { Notice } from "@/components/ui/notice";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { projectHue } from "@/lib/projectColor";
import { TONE_CLASSES } from "@/lib/status";
import { cn } from "@/lib/utils";
import { completionPercent, isUnassignedProject, type ProjectSummary } from "@/types/project";
import { errorMessage } from "@/lib/errors";

function NewProjectDialog({ open, onOpenChange, onCreated }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated: (p: ProjectSummary) => void;
}) {
  const [name, setName] = useState("");
  const [clientName, setClientName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError("");
    try {
      const res = await api.createProject({
        name: name.trim(),
        client_name: clientName.trim() || undefined,
        description: description.trim() || undefined,
      });
      onCreated(res.data);
      setName("");
      setClientName("");
      setDescription("");
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err, "Couldn't create the project."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={create} className="space-y-4">
          <DialogHeader>
            <DialogTitle>New project</DialogTitle>
            <DialogDescription>
              One project per client app. You'll be its project manager and decide who can see it.
            </DialogDescription>
          </DialogHeader>
          {error && <Notice tone="error">{error}</Notice>}
          <div className="space-y-2">
            <Label htmlFor="project-name">App name</Label>
            <Input id="project-name" autoFocus placeholder="Acme Mobile Banking" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="project-client">Client (optional)</Label>
            <Input id="project-client" placeholder="Acme Bank" value={clientName} onChange={(e) => setClientName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="project-description">Notes (optional)</Label>
            <Textarea id="project-description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={!name.trim() || saving}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Create project
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ProjectRow({ project, onOpen }: { project: ProjectSummary; onOpen: () => void }) {
  const pct = completionPercent(project);
  const unreadChat = useChatUnread().unreadByProject[project.id] ?? 0;
  const openIssues = project.openIssueCount ?? 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group grid w-full grid-cols-1 items-center gap-3 px-5 py-4 text-left transition-colors duration-150 first:rounded-t-xl last:rounded-b-xl hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_auto] md:gap-6"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden
          className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-semibold text-white", projectHue(project.id).chip)}
        >
          {project.name.trim().charAt(0).toUpperCase() || "?"}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">{project.name}</p>
          <p className="truncate text-sm text-muted-foreground">
            {[project.clientName, project.pm ? `PM ${project.pm.displayName || project.pm.email}` : null].filter(Boolean).join(", ")}
          </p>
        </div>
      </div>
      <div className="min-w-0">
        <div className="flex items-baseline justify-between text-xs text-muted-foreground mb-1.5">
          <span>{project.itemCount ? `${project.completedItemCount} of ${project.itemCount} items passed` : "No checklist items yet"}</span>
          {project.itemCount ? <span className="tabular font-medium text-foreground">{pct}%</span> : null}
        </div>
        <Progress value={pct} className="h-1.5" aria-label={`${pct}% of items passed`} />
      </div>
      <div className="flex items-center gap-4 text-sm text-muted-foreground md:justify-end">
        <span className="tabular">{project.brdCount ?? 0} BRD{project.brdCount === 1 ? "" : "s"}</span>
        <span className="tabular">{project.memberCount ?? 0} member{project.memberCount === 1 ? "" : "s"}</span>
        {unreadChat > 0 && (
          <span className="tabular inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-primary">
            <MessagesSquare className="h-3.5 w-3.5" aria-hidden /> {badgeLabel(unreadChat)} new
            <span className="sr-only"> chat {unreadChat === 1 ? "message" : "messages"}</span>
          </span>
        )}
        {openIssues > 0 ? (
          <span className={cn("tabular inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", TONE_CLASSES.danger.pill)}>
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> {openIssues} open
          </span>
        ) : (
          <span className={TONE_CLASSES.success.text}>No open issues</span>
        )}
      </div>
    </button>
  );
}

export function ProjectsList() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const { projects, loading, reloadProjects } = useProjectFilter();
  const [creating, setCreating] = useState(false);
  const canCreate = profile?.role === "pm_ba" || profile?.role === "admin";

  const real = projects.filter((p) => !isUnassignedProject(p));
  const unassigned = projects.filter(isUnassignedProject);

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Projects"
        description={canCreate ? "Each client app you're running UAT for." : "Client apps you've been added to."}
        action={
          canCreate ? (
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4 mr-2" /> New project
            </Button>
          ) : undefined
        }
      />

      {unassigned.length > 0 && canCreate && (
        <Notice tone="warning">
          Some BRDs from before projects existed are waiting in “Unassigned” projects. Open one and move each BRD into the right client project.
        </Notice>
      )}

      {loading && projects.length === 0 ? (
        <LoadingState message="Loading projects…" />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={canCreate ? "Create your first project" : "You're not on any project yet"}
          description={canCreate ? "Start with the client app you're testing, then add your testers and business owners." : "Ask your project manager to add you."}
          action={canCreate ? { label: "New project", onClick: () => setCreating(true) } : undefined}
        />
      ) : (
        <div className="divide-y rounded-xl border bg-card shadow-xs">
          {[...real, ...unassigned].map((p) => (
            <ProjectRow key={p.id} project={p} onOpen={() => navigate(`/projects/${p.id}`)} />
          ))}
        </div>
      )}

      <NewProjectDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={async (p) => {
          await reloadProjects();
          navigate(`/projects/${p.id}`);
        }}
      />
    </div>
  );
}
