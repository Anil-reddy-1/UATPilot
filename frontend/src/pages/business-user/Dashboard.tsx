import { useCallback, useState, useEffect, Fragment } from "react";
import { useProjectFilter } from "@/context/ProjectFilterContext";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/utils/api";
import { ReportIssueModal } from "@/components/ReportIssueModal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { LoadingState } from "@/components/ui/loading-state";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { DataTable, DataTableHeader, DataTableBody, DataTableRow, DataTableHead, DataTableCell } from "@/components/ui/data-table";
import {
  ClipboardList,
  Loader2,
  ListChecks,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Bug,
  CircleDot,
  type LucideIcon,
} from "lucide-react";

import { statusVariants } from "@/components/ui/status-badge";
import { errorMessage } from "@/lib/errors";

interface ChecklistItem {
  id: string;
  checklistId: string;
  sourceAcReference: string;
  description: string;
  assignedTo: string;
  status: "pending" | "in_progress" | "completed" | "blocked" | "issue_raised";
  comment: string | null;
  evidenceUrl: string | null;
  dueAt: string | null;
  completedAt: string | null;
  createdAt: string;
  checklist?: { id: string; releaseName: string; status: string };
  project?: { id: string; name: string } | null;
}

const STATUS_LABEL: Record<string, string> = {
  pending: "Not started",
  in_progress: "Testing",
  completed: "Passed",
  blocked: "Blocked",
  issue_raised: "Issue raised",
};

const STATUS_TRANSITIONS: Record<string, string[]> = {
  pending: ["in_progress", "blocked"],
  in_progress: ["completed", "blocked", "pending"],
  completed: ["pending"],
  blocked: ["pending", "in_progress"],
  issue_raised: ["pending", "in_progress"],
};

const statusBadge: Record<string, { className: string; icon: LucideIcon }> = {
  pending:      { className: "bg-slate-100 text-slate-600 border-slate-200",   icon: Clock },
  in_progress:  { className: "bg-blue-50 text-blue-700 border-blue-200",       icon: CircleDot },
  completed:    { className: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: CheckCircle2 },
  blocked:      { className: "bg-amber-50 text-amber-700 border-amber-200",     icon: AlertTriangle },
  issue_raised: { className: "bg-rose-50 text-rose-700 border-rose-200",        icon: Bug },
};

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export function BusinessUserDashboard() {
  const { profile } = useAuth();
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [stats, setStats] = useState({ total: 0, pending: 0, inProgress: 0, completed: 0, blocked: 0 });
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Status update modal
  const [selectedItem, setSelectedItem] = useState<ChecklistItem | null>(null);
  const [newStatus, setNewStatus] = useState("");
  const [comment, setComment] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");

  // Issue reporting
  const [reportingIssueForItem, setReportingIssueForItem] = useState<ChecklistItem | null>(null);

  const { selectedProjectId } = useProjectFilter();
  // Group by project; the switcher narrows to one project
  const visibleItems = items
    .filter((i) => !selectedProjectId || i.project?.id === selectedProjectId)
    .slice()
    .sort((a, b) => (a.project?.name ?? "").localeCompare(b.project?.name ?? ""));
  // Fetching is kept free of state updates so the effect can apply the result
  // in a callback; retries and post-update refreshes go through fetchMyItems.
  const fetchDashboard = useCallback(
    () => Promise.all([api.getMyItems(), api.getBusinessUserStats(selectedProjectId)]),
    [selectedProjectId]
  );
  const applyDashboard = useCallback(([itemsRes, statsRes]: Awaited<ReturnType<typeof fetchDashboard>>) => {
    setItems(itemsRes.data || []);
    if (statsRes.success) setStats(statsRes.data);
  }, []);
  const failDashboard = useCallback((err: unknown) => {
    setError(errorMessage(err, "Failed to load dashboard data"));
    setItems([]);
  }, []);

  // Spinner until data for the current project filter has arrived, and during refreshes.
  const projectKey = selectedProjectId ?? "all";
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const loading = loadedKey !== projectKey || refreshing;

  useEffect(() => {
    let cancelled = false;
    fetchDashboard()
      .then((res) => {
        if (cancelled) return;
        setError("");
        applyDashboard(res);
      })
      .catch((err) => {
        if (!cancelled) failDashboard(err);
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(projectKey);
      });
    return () => {
      cancelled = true;
    };
  }, [projectKey, fetchDashboard, applyDashboard, failDashboard]);

  const fetchMyItems = async () => {
    try {
      setRefreshing(true);
      setError("");
      applyDashboard(await fetchDashboard());
    } catch (err) {
      failDashboard(err);
    } finally {
      setRefreshing(false);
    }
  };

  const openStatusModal = (item: ChecklistItem) => {
    setSelectedItem(item);
    setNewStatus(item.status);
    setComment(item.comment || "");
    setEvidenceUrl(item.evidenceUrl || "");
  };

  const closeStatusModal = () => {
    setSelectedItem(null);
    setNewStatus("");
    setComment("");
    setEvidenceUrl("");
  };

  const handleStatusUpdate = async () => {
    if (!selectedItem || !newStatus) return;
    setUpdatingId(selectedItem.id);
    try {
      await api.updateChecklistItemStatus(selectedItem.id, newStatus, comment.trim() || undefined, evidenceUrl.trim() || undefined);
      await fetchMyItems();
      closeStatusModal();
    } catch (error) {
      alert(`Failed to update status: ${errorMessage(error, "unexpected error")}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const formatDate = (d: string | null) => {
    if (!d) return "Not set";
    return new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <PageHeader
        greeting={greeting()}
        title={profile?.displayName || profile?.email?.split("@")[0] || "User"}
        description="Your assigned UAT tasks"
      />

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Assigned to Me"
          value={stats.total}
          icon={ClipboardList}
          iconColor="text-blue-600"
          iconBg="bg-blue-50"
        />
        <StatCard
          label="Pending"
          value={stats.pending}
          icon={Clock}
          iconColor="text-slate-600"
          iconBg="bg-slate-50"
        />
        <StatCard
          label="In Progress"
          value={stats.inProgress}
          icon={CircleDot}
          iconColor="text-blue-600"
          iconBg="bg-blue-50"
        />
        <StatCard
          label="Blocked/Issues"
          value={stats.blocked}
          icon={AlertTriangle}
          iconColor="text-amber-600"
          iconBg="bg-amber-50"
        />
      </div>

      {error && (
        <ErrorState message={error} onRetry={fetchMyItems} />
      )}

      {/* Tasks table */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-primary" /> My Tasks
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <LoadingState message="Loading your tasks…" />
          ) : visibleItems.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No tasks assigned yet"
              description="Your PM/BA will assign UAT tasks once they're ready."
            />
          ) : (
            <DataTable>
              <DataTableHeader>
                <tr>
                  <DataTableHead>Description</DataTableHead>
                  <DataTableHead hideOnMobile>Release</DataTableHead>
                  <DataTableHead>Status</DataTableHead>
                  <DataTableHead hideOnMobile>Due Date</DataTableHead>
                  <DataTableHead>Actions</DataTableHead>
                </tr>
              </DataTableHeader>
              <DataTableBody>
                {visibleItems.map((item, index) => {
                  const cfg = statusBadge[item.status] || statusBadge.pending;
                  const projectName = item.project?.name ?? "Other";
                  const startsProject = index === 0 || (visibleItems[index - 1].project?.name ?? "Other") !== projectName;
                  return (
                    <Fragment key={item.id}>
                    {startsProject && (
                      <tr>
                        <th colSpan={5} scope="colgroup" className="bg-muted/40 px-4 py-2 text-left text-sm font-semibold">
                          {projectName}
                        </th>
                      </tr>
                    )}
                    <DataTableRow>
                      <DataTableCell className="max-w-md">
                        <div>
                          <span className="text-sm whitespace-pre-wrap block">{item.description}</span>
                          {/* Mobile-only additional info */}
                          <div className="flex flex-col gap-1 mt-2 sm:hidden text-xs text-muted-foreground">
                            <span>{item.checklist?.releaseName || "N/A"}</span>
                            <span>Due: {formatDate(item.dueAt)}</span>
                          </div>
                        </div>
                      </DataTableCell>
                      <DataTableCell hideOnMobile>
                        <span className="text-sm">{item.checklist?.releaseName || "N/A"}</span>
                      </DataTableCell>
                      <DataTableCell>
                        <StatusBadge
                          status={STATUS_LABEL[item.status] ?? item.status}
                          icon={cfg.icon}
                          variant={statusVariants[item.status]?.variant || "neutral"}
                        />
                      </DataTableCell>
                      <DataTableCell className="text-muted-foreground" hideOnMobile>
                        {formatDate(item.dueAt)}
                      </DataTableCell>
                      <DataTableCell>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <Button 
                            size="sm" 
                            onClick={() => openStatusModal(item)} 
                            disabled={updatingId === item.id}
                            className="w-full sm:w-auto"
                          >
                            Update
                          </Button>
                          <Button 
                            size="sm" 
                            variant="destructive" 
                            onClick={() => setReportingIssueForItem(item)} 
                            disabled={updatingId === item.id}
                            className="w-full sm:w-auto"
                          >
                            <Bug className="h-3.5 w-3.5 sm:mr-1.5" />
                            <span className="hidden sm:inline">Report Issue</span>
                            <span className="sm:hidden">Issue</span>
                          </Button>
                        </div>
                      </DataTableCell>
                    </DataTableRow>
                    </Fragment>
                  );
                })}
              </DataTableBody>
            </DataTable>
          )}
        </CardContent>
      </Card>

      {/* Status Update Dialog */}
      <Dialog open={!!selectedItem} onOpenChange={(open) => { if (!open) closeStatusModal(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Task Status</DialogTitle>
            <DialogDescription className="mt-2 rounded-lg bg-muted p-3 text-xs">
              {selectedItem?.description}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Status *</label>
              <Select value={newStatus} onValueChange={setNewStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={selectedItem?.status || "pending"}>
                    {STATUS_LABEL[selectedItem?.status || "pending"]} (current)
                  </SelectItem>
                  {(STATUS_TRANSITIONS[selectedItem?.status || ""] || []).map((s) => (
                    <SelectItem key={s} value={s}>{STATUS_LABEL[s] ?? s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Only valid transitions are shown</p>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Comment</label>
              <Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Add notes (optional)" rows={3} />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Evidence URL</label>
              <Input value={evidenceUrl} onChange={(e) => setEvidenceUrl(e.target.value)} placeholder="https://example.com/screenshot.png" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeStatusModal}>Cancel</Button>
            <Button onClick={handleStatusUpdate} disabled={updatingId === selectedItem?.id || !newStatus}>
              {updatingId === selectedItem?.id ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Updating…</> : "Update Status"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Report Issue Modal */}
      {reportingIssueForItem && (
        <ReportIssueModal
          checklistItemId={reportingIssueForItem.id}
          checklistItemDescription={reportingIssueForItem.description}
          onClose={() => setReportingIssueForItem(null)}
          onSuccess={() => fetchMyItems()}
        />
      )}
    </div>
  );
}
