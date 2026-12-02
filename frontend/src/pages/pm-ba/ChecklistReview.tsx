import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, Pencil, Plus, Sparkles, Trash2, FolderPlus } from "lucide-react";
import { api } from "@/utils/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Notice } from "@/components/ui/notice";
import { StatusBadge } from "@/components/ui/status-badge";
import { SegmentedBar } from "@/components/ui/segmented-bar";
import { ProjectChip } from "@/components/ui/project-chip";
import { LoadingState } from "@/components/ui/loading-state";
import { AddChecklistItemForm } from "@/components/AddChecklistItemForm";
import { ChecklistGroupCard } from "@/components/ChecklistGroupCard";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ProjectMember } from "@/types/project";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { usePageTitle } from "@/context/PageTitleContext";
import { ViewScreenshotButton } from "@/components/Evidence";

interface ChecklistItem {
  id: string;
  checklistId: string;
  sourceAcReference: string | null;
  description: string;
  status: "pending" | "in_progress" | "completed" | "blocked" | "issue_raised";
  assignedTo: string | null;
  dueAt: string | null;
  groupId: string | null;
  hasEvidenceImage?: boolean;
  assignee?: { id: string; email: string; displayName: string | null } | null;
}

interface Checklist {
  id: string;
  brdId: string;
  releaseName: string;
  status: "draft" | "active" | "archived";
  brd?: { id: string; title: string };
}

interface Group {
  id: string;
  checklistId: string;
  name: string;
  description?: string;
  itemCount?: number;
  assignedUsers?: { id: string; email: string; displayName: string | null; assignedAt: string }[];
  createdAt: string;
  updatedAt: string;
}

interface Signoff {
  id: string;
  status: "draft" | "ready" | "approved" | "rejected";
  cancelledReason?: string | null;
  rejectionReason?: string | null;
  decidedAt?: string | null;
  createdAt: string;
}

interface Progress {
  pending: number;
  in_progress: number;
  completed: number;
  blocked: number;
  issue_raised: number;
  total: number;
  percentComplete: number;
}

const UNASSIGNED = "__unassigned__";
const NO_GROUP = "__none__";
const ALL_GROUPS = "__all__";

const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export function ChecklistReview() {
  const { id = "" } = useParams();
  const navigate = useNavigate();

  const [checklist, setChecklist] = useState<Checklist | null>(null);
  usePageTitle(checklist ? `Checklist: ${checklist.releaseName}` : null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [signoffs, setSignoffs] = useState<Signoff[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  // Spinner until data for the current checklist id has loaded once.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const loading = loadedId !== id;
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState<{ tone: "success" | "error" | "info" | "warning"; text: string } | null>(null);

  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<ChecklistItem | null>(null);
  const [edit, setEdit] = useState({ description: "", reference: "", dueAt: "", groupId: NO_GROUP });
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [groupFilter, setGroupFilter] = useState(ALL_GROUPS);
  const [newGroupName, setNewGroupName] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);

  // Fetching is kept free of state updates so the mount effect can apply the
  // result in a callback; actions re-run the same fetch through `load`.
  const fetchChecklistData = useCallback(async () => {
    const res = await api.getChecklist(id);
    const cl: Checklist = res.data.checklist;
    const [groupsRes, signoffsRes, membersRes, progressRes] = await Promise.allSettled([
      api.getChecklistGroups(id),
      api.getSignoffs({ checklistId: id, limit: 20 }),
      res.data.projectId ? api.getProjectMembers(res.data.projectId) : Promise.resolve({ data: [] }),
      cl.status !== "draft" ? api.getChecklistProgress(id) : Promise.resolve(null),
    ]);
    return { res, cl, groupsRes, signoffsRes, membersRes, progressRes };
  }, [id]);

  const applyChecklistData = useCallback((d: Awaited<ReturnType<typeof fetchChecklistData>>) => {
    setChecklist(d.cl);
    setItems(d.res.data.items || []);
    setProjectId(d.res.data.projectId ?? null);
    if (d.groupsRes.status === "fulfilled") setGroups(d.groupsRes.value.data || []);
    if (d.signoffsRes.status === "fulfilled") setSignoffs(d.signoffsRes.value.data || []);
    if (d.membersRes.status === "fulfilled") setMembers(d.membersRes.value.data || []);
    if (d.progressRes.status === "fulfilled" && d.progressRes.value) setProgress(d.progressRes.value.data.progress);
  }, []);

  const load = useCallback(async () => {
    try {
      applyChecklistData(await fetchChecklistData());
    } catch (err) {
      setLoadError(errorMessage(err, "Couldn't load this checklist."));
    } finally {
      setLoadedId(id);
    }
  }, [id, fetchChecklistData, applyChecklistData]);

  useEffect(() => {
    let cancelled = false;
    fetchChecklistData()
      .then((d) => {
        if (!cancelled) applyChecklistData(d);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(errorMessage(err, "Couldn't load this checklist."));
      })
      .finally(() => {
        if (!cancelled) setLoadedId(id);
      });
    return () => {
      cancelled = true;
    };
  }, [id, fetchChecklistData, applyChecklistData]);

  const testers = useMemo(() => members.filter((m) => m.role === "business_user"), [members]);
  const latestSignoff = signoffs[0] ?? null;
  const readySignoff = signoffs.find((s) => s.status === "ready") ?? null;
  const approvedSignoff = signoffs.find((s) => s.status === "approved") ?? null;
  const readOnly = checklist?.status === "archived" || Boolean(approvedSignoff);
  const visibleItems = items.filter((i) =>
    groupFilter === ALL_GROUPS ? true : groupFilter === NO_GROUP ? !i.groupId : i.groupId === groupFilter
  );
  const groupName = (gid: string | null) => groups.find((g) => g.id === gid)?.name;

  const run = async (key: string, action: () => Promise<void>, errorPrefix: string) => {
    setBusy(key);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      setNotice({ tone: "error", text: `${errorPrefix}: ${errorMessage(err, "unexpected error")}` });
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  };

  const activate = () =>
    run("activate", async () => {
      await api.updateChecklistStatus(id, "active");
      setNotice({ tone: "success", text: "Checklist activated. Assign items to testers below." });
      await load();
    }, "Couldn't activate the checklist");

  const assign = (item: ChecklistItem, userId: string) =>
    run(`assign-${item.id}`, async () => {
      await api.assignChecklistItem(item.id, userId);
      await load();
    }, "Couldn't assign the item");

  const startEdit = (item: ChecklistItem) => {
    setEditing(item);
    setEdit({
      description: item.description,
      reference: item.sourceAcReference ?? "",
      dueAt: toLocalInput(item.dueAt),
      groupId: item.groupId ?? NO_GROUP,
    });
  };

  const saveEdit = () =>
    editing &&
    run(`edit-${editing.id}`, async () => {
      await api.updateChecklistItem(editing.id, {
        description: edit.description.trim(),
        sourceAcReference: edit.reference.trim() || null,
        dueAt: edit.dueAt ? new Date(edit.dueAt).toISOString() : null,
        groupId: edit.groupId === NO_GROUP ? null : edit.groupId,
      });
      const who = editing.assignee?.displayName || editing.assignee?.email;
      setNotice({
        tone: "success",
        text: who ? `Item updated. ${who} has been notified.` : "Item updated.",
      });
      setEditing(null);
      await load();
    }, "Couldn't save the item");

  const remove = (item: ChecklistItem) =>
    run(`delete-${item.id}`, async () => {
      await api.deleteChecklistItem(item.id);
      setNotice({ tone: "success", text: "Item deleted." });
      await load();
    }, "Couldn't delete the item");

  const generateSignoff = () =>
    run("signoff", async () => {
      const res = await api.generateSignoff(id);
      navigate(`/dashboard/pm-ba/signoff/${res.data.id}`);
    }, "Couldn't generate the sign-off");

  const createGroup = () =>
    newGroupName.trim() &&
    run("group-create", async () => {
      await api.createChecklistGroup(id, { name: newGroupName.trim() });
      setNewGroupName("");
      await load();
    }, "Couldn't create the group");

  if (loading) return <div className="p-6 lg:p-8"><LoadingState message="Loading checklist…" /></div>;
  if (loadError || !checklist) {
    return (
      <div className="p-6 lg:p-8 max-w-3xl mx-auto space-y-4">
        <Notice tone="error">{loadError || "Checklist not found."}</Notice>
        <Button variant="ghost" onClick={() => navigate("/projects")}><ArrowLeft className="h-4 w-4 mr-2" aria-hidden /> Projects</Button>
      </div>
    );
  }

  const notCompleted = progress ? progress.total - progress.completed : 0;
  const signoffBlocker =
    !progress ? "Loading progress…" :
    progress.total === 0 ? "Add at least one item." :
    notCompleted > 0 ? `${notCompleted} item${notCompleted === 1 ? "" : "s"} still to pass${progress.issue_raised ? `, ${progress.issue_raised} with open issues` : ""}.` :
    null;

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="space-y-3">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 text-muted-foreground"
          onClick={() => navigate(projectId ? `/projects/${projectId}` : "/projects")}
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" aria-hidden />
          {projectId && <ProjectChip id={projectId} className="mr-1.5" />}
          Back to project
        </Button>
        <div className="flex flex-col sm:flex-row sm:items-end gap-4 justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{checklist.brd?.title ?? "Checklist"}</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {checklist.releaseName}. <span className="tabular">{items.length}</span> item{items.length === 1 ? "" : "s"}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              status={readOnly ? "Signed off" : checklist.status === "draft" ? "Draft" : "UAT in progress"}
              variant={readOnly ? "success" : checklist.status === "draft" ? "neutral" : "info"}
            />
            {checklist.status === "draft" &&
              (confirm === "activate" ? (
                <>
                  <Button onClick={activate} disabled={busy === "activate" || items.length === 0}>
                    {busy === "activate" && <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden />}
                    Activate for testing
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirm(null)}>Not yet</Button>
                </>
              ) : (
                <Button onClick={() => setConfirm("activate")} disabled={items.length === 0}>Activate checklist</Button>
              ))}
          </div>
        </div>
      </div>

      {/* Sign-off state */}
      {readOnly ? (
        <Notice tone="success">
          Signed off{approvedSignoff?.decidedAt ? ` on ${new Date(approvedSignoff.decidedAt).toLocaleDateString()}` : ""}. This checklist is read only; new changes need a new UAT cycle.
        </Notice>
      ) : readySignoff ? (
        <Notice tone="info">
          A sign-off is waiting for the business owner. Adding, editing or reassigning items will withdraw it.{" "}
          <button type="button" className="underline underline-offset-2 font-medium" onClick={() => navigate(`/dashboard/pm-ba/signoff/${readySignoff.id}`)}>
            View sign-off
          </button>
        </Notice>
      ) : latestSignoff?.status === "draft" && latestSignoff.cancelledReason ? (
        <Notice tone="warning">Sign-off withdrawn: {latestSignoff.cancelledReason}. It will be regenerated when every item passes again.</Notice>
      ) : latestSignoff?.status === "rejected" && latestSignoff.rejectionReason ? (
        <Notice tone="warning">The business owner rejected the last sign-off: {latestSignoff.rejectionReason}</Notice>
      ) : null}

      {checklist.status === "draft" && (
        <Notice tone="info">
          Check each item against its BRD reference before activating: the reference is your safeguard against AI mistakes. Testers only see the checklist once it's active.
        </Notice>
      )}

      {notice && <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.text}</Notice>}

      {/* Progress */}
      {checklist.status !== "draft" && progress && (
        <section aria-label="Progress" className="rounded-xl border bg-card p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-sm text-muted-foreground">Passed</p>
              <p className="tabular mt-1 text-2xl font-semibold tracking-tight">
                {progress.completed}
                <span className="text-base font-medium text-muted-foreground"> / {progress.total}</span>
                <span className="ml-2 text-sm font-normal text-muted-foreground">{progress.percentComplete}%</span>
              </p>
            </div>
            {!readOnly && (
              <div className="flex flex-col items-start sm:items-end gap-1.5">
                {readySignoff ? (
                  <Button variant="outline" onClick={() => navigate(`/dashboard/pm-ba/signoff/${readySignoff.id}`)}>View sign-off</Button>
                ) : (
                  <Button onClick={generateSignoff} disabled={Boolean(signoffBlocker) || busy === "signoff"}>
                    {busy === "signoff" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4 mr-2" aria-hidden />}
                    Generate sign-off
                  </Button>
                )}
                {!readySignoff && signoffBlocker && <p className="text-xs text-muted-foreground">{signoffBlocker}</p>}
              </div>
            )}
          </div>
          <SegmentedBar
            showLegend
            counts={{
              completed: progress.completed,
              in_progress: progress.in_progress,
              blocked: progress.blocked,
              issue_raised: progress.issue_raised,
              pending: progress.pending,
            }}
          />
        </section>
      )}

      {/* Groups */}
      {(groups.length > 0 || !readOnly) && (
        <section aria-labelledby="groups-heading" className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 id="groups-heading" className="text-[15px] font-semibold">Groups</h2>
            {!readOnly && (
              <div className="flex gap-2">
                <Input
                  className="sm:w-64"
                  placeholder="New group, e.g. Payments"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && createGroup()}
                  aria-label="New group name"
                />
                <Button variant="outline" onClick={createGroup} disabled={!newGroupName.trim() || busy === "group-create"}>
                  <FolderPlus className="h-4 w-4 mr-2" aria-hidden /> Add group
                </Button>
              </div>
            )}
          </div>
          {groups.length === 0 ? (
            <p className="text-sm text-muted-foreground">Group related items to assign them to a tester in one go.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {groups.map((g) => (
                <ChecklistGroupCard
                  key={g.id}
                  group={g}
                  businessUsers={testers}
                  isReadOnly={readOnly || checklist.status === "draft"}
                  onAssignUser={async (gid, uid) => {
                    await run("group", async () => { await api.assignUserToGroup(gid, uid); await load(); }, "Couldn't add the tester to the group");
                  }}
                  onRemoveUser={async (gid, uid) => {
                    await run("group", async () => { await api.removeUserFromGroup(gid, uid); await load(); }, "Couldn't remove the tester");
                  }}
                  onBulkAssign={async (gid) => {
                    await run("group", async () => {
                      await api.bulkAssignGroup(gid);
                      setNotice({ tone: "success", text: "Unassigned items in the group were assigned." });
                      await load();
                    }, "Couldn't assign the group");
                  }}
                  onEditGroup={(gid) => setRenaming({ id: gid, name: g.name })}
                  onDeleteGroup={(gid) => run("group", async () => { await api.deleteChecklistGroup(gid); await load(); }, "Couldn't delete the group")}
                  onViewItems={(gid) => setGroupFilter(gid)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Items */}
      <section aria-labelledby="items-heading" className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 id="items-heading" className="flex items-center gap-2 text-[15px] font-semibold">
            Items
            <span className="tabular text-sm font-normal text-muted-foreground">{visibleItems.length}</span>
          </h2>
          <div className="flex gap-2">
            {groups.length > 0 && (
              <Select value={groupFilter} onValueChange={setGroupFilter}>
                <SelectTrigger className="w-48" aria-label="Filter items by group"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_GROUPS}>All items</SelectItem>
                  <SelectItem value={NO_GROUP}>Not in a group</SelectItem>
                  {groups.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            {!readOnly && !adding && (
              <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4 mr-2" aria-hidden /> Add item</Button>
            )}
          </div>
        </div>

        {adding && (
          <AddChecklistItemForm
            checklistId={id}
            members={members}
            groups={groups}
            canAssign={checklist.status === "active"}
            onCancel={() => setAdding(false)}
            onAdded={async () => {
              setAdding(false);
              setNotice({ tone: "success", text: "Item added." });
              await load();
            }}
          />
        )}

        {visibleItems.length === 0 ? (
          <p className="rounded-xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
            {items.length === 0 ? "No items yet. Add the first one." : "No items in this group."}
          </p>
        ) : (
          <ol className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs">
            {visibleItems.map((item) => {
              const isEditing = editing?.id === item.id;
              return (
                <li key={item.id} className={cn("px-4 py-4 sm:px-5", isEditing && "bg-accent/40 ring-1 ring-inset ring-primary/30")}>
                  {isEditing ? (
                    <div className="space-y-4">
                      {item.assignedTo && (
                        <Notice tone="info">
                          {item.assignee?.displayName || item.assignee?.email || "The tester"} will be told what changed
                          {item.status === "completed" ? ", and the item goes back to “Not started” so it gets retested" : ""}.
                        </Notice>
                      )}
                      <div className="space-y-2">
                        <Label htmlFor={`d-${item.id}`}>What should the tester check?</Label>
                        <Textarea id={`d-${item.id}`} rows={3} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor={`r-${item.id}`}>BRD reference</Label>
                          <Input id={`r-${item.id}`} value={edit.reference} onChange={(e) => setEdit({ ...edit, reference: e.target.value })} />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor={`due-${item.id}`}>Due</Label>
                          <Input id={`due-${item.id}`} type="datetime-local" value={edit.dueAt} onChange={(e) => setEdit({ ...edit, dueAt: e.target.value })} />
                        </div>
                        {groups.length > 0 && (
                          <div className="space-y-2">
                            <Label htmlFor={`g-${item.id}`}>Group</Label>
                            <Select value={edit.groupId} onValueChange={(v) => setEdit({ ...edit, groupId: v })}>
                              <SelectTrigger id={`g-${item.id}`}><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value={NO_GROUP}>No group</SelectItem>
                                {groups.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <Button onClick={saveEdit} disabled={!edit.description.trim() || busy === `edit-${item.id}`}>
                          {busy === `edit-${item.id}` && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                          Save changes
                        </Button>
                        <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-col-reverse items-start gap-2 sm:flex-row sm:gap-4">
                        <p className="max-w-prose flex-1 text-sm leading-relaxed text-foreground whitespace-pre-wrap">{item.description}</p>
                        {checklist.status !== "draft" && <StatusBadge status={item.status} className="sm:ml-auto" />}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span>BRD reference: <span className="font-medium text-foreground">{item.sourceAcReference || "none"}</span></span>
                        {item.dueAt && <span>Due {new Date(item.dueAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</span>}
                        {groupName(item.groupId) && <span>Group: {groupName(item.groupId)}</span>}
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        {checklist.status === "active" && !readOnly ? (
                          <Select
                            value={item.assignedTo ?? UNASSIGNED}
                            onValueChange={(v) => v !== UNASSIGNED && assign(item, v)}
                            disabled={busy === `assign-${item.id}`}
                          >
                            <SelectTrigger className="sm:w-64" aria-label={`Tester for item: ${item.description.slice(0, 40)}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value={UNASSIGNED} disabled>Not assigned</SelectItem>
                              {testers.map((m) => <SelectItem key={m.id} value={m.id}>{m.displayName || m.email}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        ) : item.assignee ? (
                          <span className="text-xs text-muted-foreground">Tester: <span className="text-foreground">{item.assignee.displayName || item.assignee.email}</span></span>
                        ) : null}
                        {checklist.status === "active" && !readOnly && testers.length === 0 && (
                          <span className="text-xs text-muted-foreground">Add testers to the project to assign items.</span>
                        )}
                        {item.hasEvidenceImage && <ViewScreenshotButton itemId={item.id} description={item.description} />}
                        {!readOnly && (
                          <div className="flex gap-1 sm:ml-auto">
                            <Button size="sm" variant="ghost" onClick={() => startEdit(item)}><Pencil className="h-3.5 w-3.5 mr-1.5" aria-hidden /> Edit</Button>
                            {confirm === `delete-${item.id}` ? (
                              <>
                                <Button size="sm" variant="destructive" onClick={() => remove(item)} disabled={busy === `delete-${item.id}`}>Delete item</Button>
                                <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>Keep</Button>
                              </>
                            ) : (
                              <Button size="sm" variant="ghost" onClick={() => setConfirm(`delete-${item.id}`)} aria-label="Delete item">
                                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <Dialog open={Boolean(renaming)} onOpenChange={(o) => !o && setRenaming(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Rename group</DialogTitle></DialogHeader>
          <Input
            aria-label="Group name"
            value={renaming?.name ?? ""}
            onChange={(e) => renaming && setRenaming({ ...renaming, name: e.target.value })}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRenaming(null)}>Cancel</Button>
            <Button
              disabled={!renaming?.name.trim() || busy === "group-rename"}
              onClick={() =>
                renaming &&
                run("group-rename", async () => {
                  await api.updateChecklistGroup(renaming.id, { name: renaming.name.trim() });
                  setRenaming(null);
                  await load();
                }, "Couldn't rename the group")
              }
            >
              Save name
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
