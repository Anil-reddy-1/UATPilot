import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/utils/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Notice } from "@/components/ui/notice";
import { SegmentedBar } from "@/components/ui/segmented-bar";
import { statusInfo, TEST_STATUS_ORDER, TONE_CLASSES } from "@/lib/status";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  BarChart3,
  Loader2,
  Eye,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  CircleDot,
  Users,
  ClipboardList,
} from "lucide-react";
import { errorMessage } from "@/lib/errors";

interface Checklist {
  id: string;
  releaseName: string;
  status: "draft" | "active" | "archived";
  createdAt: string;
  itemCount: number;
}

interface ProgressData {
  pending: number;
  in_progress: number;
  completed: number;
  blocked: number;
  issue_raised: number;
  total: number;
  percentComplete: number;
}

interface ChecklistProgress {
  checklistId: string;
  releaseName: string;
  progress: ProgressData;
}

interface UserWorkload {
  userId: string;
  email: string;
  displayName: string | null;
  assignedCount: number;
  completedCount: number;
  pendingCount: number;
  overdueCount: number;
}

export function ProgressMonitoring() {
  const navigate = useNavigate();
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [selectedChecklistId, setSelectedChecklistId] = useState<string>("");
  const [progress, setProgress] = useState<ChecklistProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  // A progress error belongs to the checklist it was for, so picking another
  // checklist hides it straight away.
  const [progressFailure, setProgressFailure] = useState<{ checklistId: string; message: string } | null>(null);
  const [workloadData, setWorkloadData] = useState<UserWorkload[]>([]);
  const error =
    listError || (progressFailure?.checklistId === selectedChecklistId ? progressFailure.message : "");

  useEffect(() => {
    let cancelled = false;
    api
      .getChecklists({ status: "active", limit: 100 })
      .then((response) => {
        if (cancelled) return;
        const checklistsData: Checklist[] = response.data || [];
        setChecklists(checklistsData);
        // Auto-select the first checklist unless one is already chosen
        if (checklistsData.length > 0) setSelectedChecklistId((cur) => cur || checklistsData[0].id);
      })
      .catch((err) => {
        if (!cancelled) setListError(errorMessage(err, "Failed to load checklists"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedChecklistId) return;
    let cancelled = false;
    api
      .getChecklistProgress(selectedChecklistId)
      .then((response) => {
        if (cancelled) return;
        setProgress(response.data);
        // Mock workload data - in production, this would come from a dedicated API
        // For now, we'll show placeholder data
        setWorkloadData([]);
      })
      .catch((err) => {
        if (cancelled) return;
        setProgressFailure({ checklistId: selectedChecklistId, message: errorMessage(err, "Failed to load progress data") });
        setProgress(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedChecklistId]);

  const overallStats = progress
    ? {
        total: progress.progress.total,
        completed: progress.progress.completed,
        inProgress: progress.progress.in_progress,
        atRisk: progress.progress.blocked + progress.progress.issue_raised,
        completion: progress.progress.percentComplete,
      }
    : null;

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Progress monitoring"
        description="Real-time UAT progress tracking and team workload"
        action={
          checklists.length > 0 && (
            <Select value={selectedChecklistId} onValueChange={setSelectedChecklistId}>
              <SelectTrigger className="w-full sm:w-80" aria-label="Checklist">
                <SelectValue placeholder="Select a checklist" />
              </SelectTrigger>
              <SelectContent>
                {checklists.map((checklist) => (
                  <SelectItem key={checklist.id} value={checklist.id}>
                    {checklist.releaseName} ({checklist.itemCount} items)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )
        }
      />

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin mb-2" aria-hidden />
          <p className="text-sm">Loading progress data…</p>
        </div>
      ) : checklists.length === 0 ? (
        <Card>
          <EmptyState
            icon={ClipboardList}
            title="No active checklists"
            description="There are no active UAT checklists to monitor. Finalize a draft checklist to start tracking progress."
          />
        </Card>
      ) : (
        <>
          {error && <Notice tone="error">{error}</Notice>}

          {/* Overall stats */}
          {overallStats && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              <StatCard label="Total items" value={overallStats.total} icon={ClipboardList} tone="brand" />
              <StatCard label="Passed" value={overallStats.completed} icon={CheckCircle2} tone="success" />
              <StatCard label="In progress" value={overallStats.inProgress} icon={CircleDot} tone="info" />
              <StatCard label="At risk" value={overallStats.atRisk} icon={AlertTriangle} tone="warning" hint="Needs attention" />
              <StatCard label="Completion" value={`${overallStats.completion}%`} icon={TrendingUp} tone="brand" />
            </div>
          )}

          {/* Status breakdown */}
          {progress && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-muted-foreground" aria-hidden />
                  {progress.releaseName}: status breakdown
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-3">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-sm text-muted-foreground">Overall completion</span>
                    <span className="tabular text-2xl font-semibold tracking-tight">
                      {progress.progress.percentComplete}%
                    </span>
                  </div>
                  <SegmentedBar
                    counts={{
                      completed: progress.progress.completed,
                      in_progress: progress.progress.in_progress,
                      blocked: progress.progress.blocked,
                      issue_raised: progress.progress.issue_raised,
                      pending: progress.progress.pending,
                    }}
                  />
                </div>

                <dl className="grid grid-cols-2 sm:grid-cols-5 gap-px overflow-hidden rounded-lg border bg-border">
                  {TEST_STATUS_ORDER.map((key) => {
                    const info = statusInfo(key);
                    return (
                      <div key={key} className="bg-card px-4 py-3">
                        <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <span className={cn("size-2 rounded-full", TONE_CLASSES[info.tone].dot)} aria-hidden />
                          {info.label}
                        </dt>
                        <dd className="tabular mt-1 text-xl font-semibold">{progress.progress[key]}</dd>
                      </div>
                    );
                  })}
                </dl>

                <div>
                  <Button variant="outline" onClick={() => navigate(`/checklist/${progress.checklistId}/review`)}>
                    <Eye className="h-4 w-4 mr-2" aria-hidden />
                    View checklist details
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Team workload */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-4 w-4 text-muted-foreground" aria-hidden />
                Team workload distribution
              </CardTitle>
            </CardHeader>
            {workloadData.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No assignment data"
                description="Workload data will appear once items are assigned to business users."
                className="py-10"
              />
            ) : (
              <ul className="divide-y border-t">
                {workloadData.map((user) => (
                  <li key={user.userId} className="flex items-center justify-between gap-4 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{user.displayName || user.email}</p>
                      <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                    </div>
                    <dl className="flex items-center gap-6 text-sm">
                      <div className="flex flex-col-reverse text-right">
                        <dt className="text-xs text-muted-foreground">Assigned</dt>
                        <dd className="tabular font-semibold">{user.assignedCount}</dd>
                      </div>
                      <div className="flex flex-col-reverse text-right">
                        <dt className="text-xs text-muted-foreground">Done</dt>
                        <dd className={cn("tabular font-semibold", TONE_CLASSES.success.text)}>{user.completedCount}</dd>
                      </div>
                      <div className="flex flex-col-reverse text-right">
                        <dt className="text-xs text-muted-foreground">Overdue</dt>
                        <dd className={cn("tabular font-semibold", TONE_CLASSES.warning.text)}>{user.overdueCount}</dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <BarChart3 className="h-4 w-4 mt-px shrink-0" aria-hidden />
            <span>
              This dashboard updates in real time as business users complete their assigned tasks. Use the
              checklist selector above to switch between active UAT cycles. Items marked as blocked or with raised
              issues need your attention.
            </span>
          </p>
        </>
      )}
    </div>
  );
}
