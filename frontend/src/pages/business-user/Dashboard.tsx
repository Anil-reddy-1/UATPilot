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
  pending: ["in_progress", "blocked"],
  in_progress: ["completed", "blocked", "pending"],
  completed: ["pending"],
  blocked: ["pending", "in_progress"],
  issue_raised: ["pending", "in_progress"],
};

const statusBadge: Record<string, { className: string; icon: React.ElementType }> = {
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Status update modal
  const [selectedItem, setSelectedItem] = useState<ChecklistItem | null>(null);
  const [newStatus, setNewStatus] = useState("");
  const [comment, setComment] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");

  // Issue reporting
  const [reportingIssueForItem, setReportingIssueForItem] = useState<ChecklistItem | null>(null);

  useEffect(() => { fetchMyItems(); }, []);

  const fetchMyItems = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await api.getMyItems();
      setItems(response.data || []);
    } catch (error: any) {
      setError(error.message || "Failed to load checklist items");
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
      await api.updateChecklistItemStatus(selectedItem.id, newStatus, comment.trim() || undefined, evidenceUrl.trim() || undefined);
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

  // Stat counts
  const counts = {
    total: items.length,
    pending: items.filter(i => i.status === "pending").length,
    in_progress: items.filter(i => i.status === "in_progress").length,
    completed: items.filter(i => i.status === "completed").length,
    blocked: items.filter(i => i.status === "blocked").length,
  };

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div>
        <p className="text-sm text-muted-foreground">{greeting()}</p>
        <h2 className="text-2xl font-bold mt-0.5">
          {profile?.displayName || profile?.email?.split("@")[0]}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Your assigned UAT tasks</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Assigned Tasks",  value: counts.total,       icon: ClipboardList,  color: "text-blue-600",   bg: "bg-blue-50" },
          { label: "In Progress",     value: counts.in_progress, icon: CircleDot,       color: "text-violet-600", bg: "bg-violet-50" },
          { label: "Completed",       value: counts.completed,   icon: CheckCircle2,    color: "text-emerald-600",bg: "bg-emerald-50" },
          { label: "Blocked",         value: counts.blocked,     icon: AlertTriangle,   color: "text-amber-600",  bg: "bg-amber-50" },
        ].map((s) => (
          <Card key={s.label} className="stat-card-accent">
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground font-medium">{s.label}</p>
                  <p className="text-2xl font-bold mt-1">{s.value}</p>
                </div>
                <div className={`h-10 w-10 rounded-lg ${s.bg} flex items-center justify-center`}>
                  <s.icon className={`h-5 w-5 ${s.color}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      {/* Tasks table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-primary" /> My Tasks
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin mb-2" />
              <p className="text-sm">Loading your tasks…</p>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <ClipboardList className="h-12 w-12 mb-3 opacity-20" />
              <p className="font-medium">No tasks assigned yet</p>
              <p className="text-xs mt-1">Your PM/BA will assign UAT tasks once they're ready.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left">
                    <th className="pb-3 font-medium text-muted-foreground">Description</th>
                    <th className="pb-3 font-medium text-muted-foreground">Release</th>
                    <th className="pb-3 font-medium text-muted-foreground">Status</th>
                    <th className="pb-3 font-medium text-muted-foreground">Due Date</th>
                    <th className="pb-3 font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const cfg = statusBadge[item.status] || statusBadge.pending;
                    return (
                      <tr key={item.id} className="border-b last:border-0 table-row-hover">
                        <td className="py-3 max-w-[360px]">{item.description}</td>
                        <td className="py-3">{item.checklist?.releaseName || "N/A"}</td>
                        <td className="py-3">
                          <Badge variant="outline" className={cfg.className}>
                            <cfg.icon className="h-3 w-3 mr-1" />
                            {item.status.replace("_", " ")}
                          </Badge>
                        </td>
                        <td className="py-3 text-muted-foreground">{formatDate(item.dueAt)}</td>
                        <td className="py-3">
                          <div className="flex gap-2">
                            <Button size="sm" onClick={() => openStatusModal(item)} disabled={updatingId === item.id}>
                              Update Status
                            </Button>
                            <Button size="sm" variant="destructive" onClick={() => setReportingIssueForItem(item)} disabled={updatingId === item.id}>
                              <Bug className="h-3.5 w-3.5 mr-1" /> Report Issue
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
                    {(selectedItem?.status || "pending").replace("_", " ")} (current)
                  </SelectItem>
                  {(STATUS_TRANSITIONS[selectedItem?.status || ""] || []).map((s) => (
                    <SelectItem key={s} value={s}>{s.replace("_", " ")}</SelectItem>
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
