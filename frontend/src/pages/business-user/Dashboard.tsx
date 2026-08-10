import { useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/utils/api";
import { ReportIssueModal } from "@/components/ReportIssueModal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ClipboardList,
  Loader2,
  ListChecks,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Bug,
  CircleDot,
  CalendarDays,
  ExternalLink,
} from "lucide-react";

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
}

const STATUS_TRANSITIONS: Record<string, string[]> = {
  pending:      ["in_progress", "blocked"],
  in_progress:  ["completed", "blocked", "pending"],
  completed:    ["pending"],
  blocked:      ["pending", "in_progress"],
  issue_raised: ["pending", "in_progress"],
};

const statusConfig: Record<
  string,
  { label: string; className: string; icon: React.ElementType }
> = {
  pending:      { label: "Pending",      className: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/50 dark:text-slate-400",       icon: Clock },
  in_progress:  { label: "In Progress",  className: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-400",            icon: CircleDot },
  completed:    { label: "Completed",    className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-400", icon: CheckCircle2 },
  blocked:      { label: "Blocked",      className: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/20 dark:text-amber-400",        icon: AlertTriangle },
  issue_raised: { label: "Issue Raised", className: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/20 dark:text-rose-400",            icon: Bug },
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [selectedItem, setSelectedItem] = useState<ChecklistItem | null>(null);
  const [newStatus, setNewStatus] = useState("");
  const [comment, setComment] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");

  const [reportingIssueForItem, setReportingIssueForItem] = useState<ChecklistItem | null>(null);

  useEffect(() => { fetchMyItems(); }, []);

  const fetchMyItems = async () => {
    try {
      setLoading(true);
      setError("");
      const [itemsRes, statsRes] = await Promise.all([
        api.getMyItems(),
        api.getBusinessUserStats(),
      ]);
      setItems(itemsRes.data || []);
      if (statsRes.success) setStats(statsRes.data);
    } catch (error: any) {
      setError(error.message || "Failed to load dashboard data");
      setItems([]);
    } finally {
      setLoading(false);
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
      await api.updateChecklistItemStatus(
        selectedItem.id,
        newStatus,
        comment.trim() || undefined,
        evidenceUrl.trim() || undefined,
      );
      await fetchMyItems();
      closeStatusModal();
    } catch (error: any) {
      alert(`Failed to update status: ${error.message}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const formatDate = (d: string | null) => {
    if (!d) return "Not set";
    return new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  };

  const isOverdue = (dueAt: string | null, status: string) => {
    if (!dueAt || status === "completed") return false;
    return new Date(dueAt) < new Date();
  };

  return (
    <div className="p-5 sm:p-6 space-y-6 max-w-6xl mx-auto">
      {/* ── Page header ── */}
      <div>
        <p className="text-sm text-muted-foreground">{greeting()},</p>
        <h2 className="text-xl sm:text-2xl font-bold mt-0.5 tracking-tight">
          {profile?.displayName || profile?.email?.split("@")[0]}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Your assigned UAT tasks</p>
      </div>

      {/* ── Stat cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: "Assigned to Me", value: stats.total,      icon: ClipboardList, iconColor: "text-blue-600 dark:text-blue-400",    iconBg: "bg-blue-50 dark:bg-blue-900/30" },
          { label: "Pending",        value: stats.pending,    icon: Clock,         iconColor: "text-slate-500 dark:text-slate-400",  iconBg: "bg-slate-100 dark:bg-slate-800/50" },
          { label: "In Progress",    value: stats.inProgress, icon: CircleDot,     iconColor: "text-violet-600 dark:text-violet-400",iconBg: "bg-violet-50 dark:bg-violet-900/30" },
          { label: "Blocked/Issues", value: stats.blocked,    icon: AlertTriangle, iconColor: "text-amber-600 dark:text-amber-400",  iconBg: "bg-amber-50 dark:bg-amber-900/30" },
        ].map((s) => (
          <Card key={s.label} className="stat-card-accent border-border/60">
            <CardContent className="pt-5 pb-5 px-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground font-medium leading-none">{s.label}</p>
                  <p className="text-2xl font-bold mt-2 tracking-tight">{s.value}</p>
                </div>
                <div className={`h-10 w-10 rounded-xl ${s.iconBg} flex items-center justify-center shrink-0`}>
                  <s.icon className={`h-5 w-5 ${s.iconColor}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* ── Error banner ── */}
      {error && (
        <div className="flex items-center gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:bg-amber-900/20 dark:border-amber-800 dark:text-amber-400">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      {/* ── Tasks ── */}
      <Card className="border-border/60">
        <CardHeader className="pb-3 pt-5 px-5">
          <CardTitle className="text-base flex items-center gap-2">
            <ListChecks className="h-4.5 w-4.5 text-primary" />
            My Tasks
            {!loading && (
              <Badge variant="secondary" className="ml-auto text-xs">
                {items.length} task{items.length !== 1 ? "s" : ""}
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          {loading ? (
            <div className="space-y-3 py-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center gap-4 py-1">
                  <div className="skeleton h-4 flex-1" />
                  <div className="skeleton h-4 w-20" />
                  <div className="skeleton h-6 w-24 rounded-full" />
                  <div className="skeleton h-4 w-16" />
                  <div className="skeleton h-8 w-28 rounded-md" />
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <div className="h-16 w-16 rounded-2xl bg-muted flex items-center justify-center mb-4">
                <ClipboardList className="h-8 w-8 opacity-25" />
              </div>
              <p className="font-semibold text-sm">No tasks assigned yet</p>
              <p className="text-xs mt-1.5 text-center max-w-xs">
                Your PM/BA will assign UAT tasks once checklists are ready.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto -mx-5 px-5">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/60">
                    {["Description", "Release", "Status", "Due Date", "Actions"].map((h) => (
                      <th key={h} className="pb-3 pt-1 font-medium text-muted-foreground text-left text-xs pr-4 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {items.map((item) => {
                    const cfg = statusConfig[item.status] || statusConfig.pending;
                    const overdue = isOverdue(item.dueAt, item.status);
                    return (
                      <tr key={item.id} className="table-row-hover">
                        <td className="py-3 pr-4 max-w-[300px]">
                          <p className="font-medium leading-snug line-clamp-2 text-foreground">
                            {item.description}
                          </p>
                          {item.sourceAcReference && (
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              Ref: {item.sourceAcReference}
                            </p>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          <span className="text-xs font-medium text-muted-foreground">
                            {item.checklist?.releaseName || "N/A"}
                          </span>
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant="outline" className={`${cfg.className} gap-1 text-[11px]`}>
                            <cfg.icon className="h-3 w-3" />
                            {cfg.label}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4">
                          <div className={`flex items-center gap-1.5 text-xs ${overdue ? "text-rose-600 dark:text-rose-400 font-medium" : "text-muted-foreground"}`}>
                            {overdue && <CalendarDays className="h-3.5 w-3.5" />}
                            {formatDate(item.dueAt)}
                            {overdue && <span className="text-[10px] font-semibold uppercase tracking-wide">Overdue</span>}
                          </div>
                        </td>
                        <td className="py-3">
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              className="h-8 text-xs font-semibold active:scale-[0.97] transition-all"
                              onClick={() => openStatusModal(item)}
                              disabled={updatingId === item.id}
                            >
                              Update
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 text-xs text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:border-rose-800 dark:hover:bg-rose-900/20 active:scale-[0.97] transition-all"
                              onClick={() => setReportingIssueForItem(item)}
                              disabled={updatingId === item.id}
                            >
                              <Bug className="h-3.5 w-3.5" />
                              Report
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Status Update Dialog ── */}
      <Dialog open={!!selectedItem} onOpenChange={(open) => { if (!open) closeStatusModal(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CircleDot className="h-4.5 w-4.5 text-primary" />
              Update Task Status
            </DialogTitle>
            <DialogDescription asChild>
              <div className="mt-2.5 rounded-lg border border-border/60 bg-muted/50 p-3.5">
                <p className="text-xs text-foreground leading-relaxed">{selectedItem?.description}</p>
                {selectedItem?.checklist?.releaseName && (
                  <p className="text-[11px] text-muted-foreground mt-1.5 flex items-center gap-1">
                    <ExternalLink className="h-3 w-3" />
                    Release: {selectedItem.checklist.releaseName}
                  </p>
                )}
              </div>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">New Status <span className="text-destructive">*</span></label>
              <Select value={newStatus} onValueChange={setNewStatus}>
                <SelectTrigger className="h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={selectedItem?.status || "pending"}>
                    {(selectedItem?.status || "pending").replace("_", " ")} (current)
                  </SelectItem>
                  {(STATUS_TRANSITIONS[selectedItem?.status || ""] || []).map((s) => (
                    <SelectItem key={s} value={s}>{s.replace("_", " ")}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Only valid status transitions are shown.</p>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">Testing Notes</label>
              <Textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Add testing notes or observations (optional)"
                rows={3}
                className="resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">Evidence URL</label>
              <Input
                value={evidenceUrl}
                onChange={(e) => setEvidenceUrl(e.target.value)}
                placeholder="https://example.com/screenshot.png"
                className="h-10"
              />
              <p className="text-xs text-muted-foreground">Link to screenshot or testing evidence (optional).</p>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={closeStatusModal} className="h-10">
              Cancel
            </Button>
            <Button
              onClick={handleStatusUpdate}
              disabled={updatingId === selectedItem?.id || !newStatus}
              className="h-10 font-semibold active:scale-[0.98] transition-all"
            >
              {updatingId === selectedItem?.id ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Updating…</>
              ) : (
                "Update Status"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Report Issue Modal ── */}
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
