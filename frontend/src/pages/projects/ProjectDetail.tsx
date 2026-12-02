import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, FileText, FolderInput, Loader2, Sparkles, Trash2, Upload, Users, Settings2, ClipboardList, MessagesSquare } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { checklistPathForRole } from "@/lib/access";
import { useProjectFilter } from "@/context/ProjectFilterContext";
import { useChatUnread, badgeLabel } from "@/context/ChatUnreadContext";
import { api } from "@/utils/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LoadingState } from "@/components/ui/loading-state";
import { EmptyState } from "@/components/ui/empty-state";
import { Notice } from "@/components/ui/notice";
import { StatusBadge } from "@/components/ui/status-badge";
import { ProjectMembersPanel } from "@/components/ProjectMembersPanel";
import { ProjectChatPanel } from "@/components/ProjectChatPanel";
import { BrdUploadForm } from "@/components/BrdUploadForm";
import { MoveBrdDialog } from "@/components/MoveBrdDialog";
import { isUnassignedProject, type ProjectBrd, type ProjectDetail as ProjectDetailType } from "@/types/project";
import { errorMessage } from "@/lib/errors";
import { ProjectChip } from "@/components/ui/project-chip";
import { usePageTitle } from "@/context/PageTitleContext";

const checklistLabel: Record<string, { label: string; variant: "neutral" | "info" | "success" }> = {
  draft: { label: "Checklist draft", variant: "neutral" },
  active: { label: "UAT in progress", variant: "info" },
  archived: { label: "Signed off", variant: "success" },
};

const TABS = ["brds", "chat", "members", "settings"];

const formatDate = (d: string) => new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });

function SettingsPanel({ project, onSaved }: { project: ProjectDetailType; onSaved: () => void }) {
  const { profile } = useAuth();
  const [name, setName] = useState(project.name);
  const [clientName, setClientName] = useState(project.clientName ?? "");
  const [description, setDescription] = useState(project.description ?? "");
  const [pmId, setPmId] = useState(project.pmId);
  const [pms, setPms] = useState<{ id: string; email: string; displayName: string | null }[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const isAdmin = profile?.role === "admin";

  useEffect(() => {
    if (!isAdmin) return;
    api.getUsers({ role: "pm_ba", limit: 100 }).then((r) => setPms(r.data || [])).catch(() => setPms([]));
  }, [isAdmin]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await api.updateProject(project.id, {
        name: name.trim(),
        client_name: clientName.trim() || null,
        description: description.trim() || null,
        ...(isAdmin && pmId !== project.pmId ? { pm_id: pmId } : {}),
      });
      setMessage({ tone: "success", text: "Project saved." });
      onSaved();
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(err, "Couldn't save the project.") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-4 max-w-xl">
      {message && <Notice tone={message.tone} onDismiss={() => setMessage(null)}>{message.text}</Notice>}
      <div className="space-y-2">
        <Label htmlFor="s-name">App name</Label>
        <Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="s-client">Client</Label>
        <Input id="s-client" value={clientName} onChange={(e) => setClientName(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="s-desc">Notes</Label>
        <Textarea id="s-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      {isAdmin && (
        <div className="space-y-2">
          <Label htmlFor="s-pm">Project manager</Label>
          <Select value={pmId} onValueChange={setPmId}>
            <SelectTrigger id="s-pm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pms.map((u) => (
                <SelectItem key={u.id} value={u.id}>{u.displayName || u.email}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">The current PM loses access when you hand the project to someone else.</p>
        </div>
      )}
      <Button type="submit" disabled={!name.trim() || saving}>
        {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
        Save project
      </Button>
    </form>
  );
}

export function ProjectDetail() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { projects, reloadProjects } = useProjectFilter();
  const [searchParams, setSearchParams] = useSearchParams();
  const chatUnread = useChatUnread().unreadByProject[id] ?? 0;
  const [project, setProject] = useState<ProjectDetailType | null>(null);
  usePageTitle(project?.name);
  // Spinner until the project for the current route id has loaded once;
  // later reloads (after an action) refresh in place.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const loading = loadedId !== id;
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const [busyBrd, setBusyBrd] = useState<string | null>(null);
  const [moving, setMoving] = useState<ProjectBrd | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError("");
      const res = await api.getProject(id);
      setProject(res.data);
    } catch (err) {
      setError(errorMessage(err, "Project not found."));
    } finally {
      setLoadedId(id);
    }
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    api
      .getProject(id)
      .then((res) => {
        if (cancelled) return;
        setError("");
        setProject(res.data);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Project not found."));
      })
      .finally(() => {
        if (!cancelled) setLoadedId(id);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const releases = useMemo(
    () => (project ? Object.entries(project.brdsByRelease).sort(([a], [b]) => a.localeCompare(b)) : []),
    [project]
  );
  const manageable = projects.filter((p) => p.id !== id);

  const generate = async (brd: ProjectBrd) => {
    setBusyBrd(brd.id);
    try {
      const res = await api.generateChecklist(brd.id);
      navigate(`/checklist/${res.data.checklist.id}/review`);
    } catch (err) {
      setNotice({ tone: "error", text: `Couldn't generate a checklist for "${brd.title}": ${errorMessage(err, "unexpected error")}` });
    } finally {
      setBusyBrd(null);
    }
  };

  const remove = async (brd: ProjectBrd) => {
    setBusyBrd(brd.id);
    try {
      await api.deleteBrd(brd.id);
      setNotice({ tone: "success", text: `"${brd.title}" deleted.` });
      await load();
      reloadProjects();
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err, "Couldn't delete the BRD.") });
    } finally {
      setBusyBrd(null);
      setConfirmDelete(null);
    }
  };

  if (loading) return <div className="p-6 lg:p-8"><LoadingState message="Loading project…" /></div>;
  if (error || !project) {
    return (
      <div className="p-6 lg:p-8 max-w-3xl mx-auto space-y-4">
        <Button variant="ghost" onClick={() => navigate("/projects")}><ArrowLeft className="h-4 w-4 mr-2" /> All projects</Button>
        <Notice tone="error">{error || "Project not found."} You may not be a member of this project.</Notice>
      </div>
    );
  }

  const brdCount = releases.reduce((n, [, list]) => n + list.length, 0);

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <div className="space-y-3">
        <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" onClick={() => navigate("/projects")}>
          <ArrowLeft className="h-4 w-4 mr-1.5" /> All projects
        </Button>
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2.5">
            <ProjectChip id={project.id} className="size-3.5 rounded-[4px]" />
            <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground">{project.name}</h1>
          </div>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {[project.clientName, project.pm ? `Project manager: ${project.pm.displayName || project.pm.email}` : null].filter(Boolean).join(". ")}
          </p>
          {project.description && <p className="mt-1 max-w-prose text-sm text-muted-foreground">{project.description}</p>}
        </div>
      </div>

      {isUnassignedProject(project) && project.canManage && (
        <Notice tone="warning">
          This holds BRDs uploaded before projects existed. Use “Move” on each BRD to put it in the right client project; testers who aren't members there will be unassigned.
        </Notice>
      )}
      {notice && <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.text}</Notice>}

      <Tabs
        value={TABS.includes(searchParams.get("tab") ?? "") && (searchParams.get("tab") !== "settings" || project.canManage) ? (searchParams.get("tab") as string) : "brds"}
        onValueChange={(tab) => setSearchParams(tab === "brds" ? {} : { tab }, { replace: true })}
        className="space-y-4"
      >
        <TabsList>
          <TabsTrigger value="brds" className="gap-2"><FileText className="h-3.5 w-3.5" /> BRDs <span className="tabular text-muted-foreground">{brdCount}</span></TabsTrigger>
          <TabsTrigger value="chat" className="gap-2"><MessagesSquare className="h-3.5 w-3.5" /> Chat
            {chatUnread > 0 && (
              <span className="tabular ml-0.5 rounded-full bg-primary px-1.5 text-[10px] font-semibold leading-4 text-primary-foreground">
                {badgeLabel(chatUnread)}<span className="sr-only"> unread</span>
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="members" className="gap-2"><Users className="h-3.5 w-3.5" /> Members</TabsTrigger>
          {project.canManage && (
            <TabsTrigger value="settings" className="gap-2"><Settings2 className="h-3.5 w-3.5" /> Settings</TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="brds" className="space-y-6">
          {project.canManage && (
            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="flex items-center gap-2 text-[15px] font-semibold"><Upload className="h-4 w-4 text-primary" aria-hidden /> Upload a BRD</CardTitle>
              </CardHeader>
              <CardContent>
                <BrdUploadForm projectId={project.id} onUploaded={() => { load(); reloadProjects(); }} />
              </CardContent>
            </Card>
          )}

          {releases.length === 0 ? (
            <EmptyState icon={FileText} title="No BRDs yet" description={project.canManage ? "Upload the first requirements document for this app above." : "The project manager hasn't uploaded any BRDs yet."} />
          ) : (
            releases.map(([release, brds]) => (
              <section key={release} aria-labelledby={`release-${release}`} className="space-y-2">
                <h2 id={`release-${release}`} className="text-[15px] font-semibold">{release}</h2>
                <ul className="divide-y rounded-xl border bg-card shadow-xs">
                  {brds.map((brd) => {
                    const cl = brd.checklistStatus ? checklistLabel[brd.checklistStatus] : null;
                    const busy = busyBrd === brd.id;
                    // Testers open their own task list; business owners have no checklist page.
                    const checklistPath = brd.checklistId ? checklistPathForRole(profile?.role, brd.checklistId) : null;
                    return (
                      <li key={brd.id} className="flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-4">
                        <div className="flex-1 min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">{brd.title}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            {brd.originalFilename}, uploaded {formatDate(brd.createdAt)}{brd.uploaderName ? ` by ${brd.uploaderName}` : ""}
                          </p>
                        </div>
                        {cl ? <StatusBadge status={cl.label} variant={cl.variant} /> : brd.status === "failed" ? <StatusBadge status="Text extraction failed" variant="error" /> : <StatusBadge status="No checklist yet" variant="neutral" />}
                        <div className="flex items-center gap-2">
                          {brd.checklistId ? (
                            checklistPath && (
                              <Button size="sm" variant="outline" onClick={() => navigate(checklistPath)}>
                                <ClipboardList className="h-3.5 w-3.5 mr-1.5" /> {profile?.role === "business_user" ? "Open my tasks" : "Open checklist"}
                              </Button>
                            )
                          ) : project.canManage && brd.status === "uploaded" ? (
                            <Button size="sm" onClick={() => generate(brd)} disabled={busy}>
                              {busy ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 mr-1.5" />}
                              Generate checklist
                            </Button>
                          ) : null}
                          {project.canManage && (
                            <>
                              <Button size="sm" variant="ghost" onClick={() => setMoving(brd)} aria-label={`Move ${brd.title} to another project`}>
                                <FolderInput className="h-3.5 w-3.5 mr-1.5" /> Move
                              </Button>
                              {confirmDelete === brd.id ? (
                                <>
                                  <Button size="sm" variant="destructive" onClick={() => remove(brd)} disabled={busy}>
                                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Delete BRD and its checklist"}
                                  </Button>
                                  <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(null)}>Keep</Button>
                                </>
                              ) : (
                                <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(brd.id)} aria-label={`Delete ${brd.title}`}>
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </TabsContent>

        <TabsContent value="chat">
          <ProjectChatPanel key={project.id} projectId={project.id} pmId={project.pmId} canManage={project.canManage} />
        </TabsContent>

        <TabsContent value="members">
          <ProjectMembersPanel projectId={project.id} canManage={project.canManage} />
        </TabsContent>

        {project.canManage && (
          <TabsContent value="settings">
            <SettingsPanel project={project} onSaved={() => { load(); reloadProjects(); }} />
          </TabsContent>
        )}
      </Tabs>

      <MoveBrdDialog
        brd={moving}
        projects={manageable}
        currentProjectId={project.id}
        open={Boolean(moving)}
        onOpenChange={(o) => !o && setMoving(null)}
        onMoved={async (unassigned) => {
          setNotice({
            tone: "success",
            text: unassigned > 0 ? `BRD moved. ${unassigned} item${unassigned === 1 ? " was" : "s were"} unassigned because the tester isn't a member there.` : "BRD moved.",
          });
          await load();
          reloadProjects();
        }}
      />
    </div>
  );
}
