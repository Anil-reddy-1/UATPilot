import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/utils/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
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
  Clock,
  CircleDot,
  Bug,
  Users,
  ClipboardList,
  AlertCircle,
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

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed":
        return "bg-emerald-500";
      case "in_progress":
        return "bg-blue-500";
      case "pending":
        return "bg-slate-400";
      case "blocked":
        return "bg-amber-500";
      case "issue_raised":
        return "bg-rose-500";
      default:
        return "bg-slate-300";
    }
  };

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
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Progress Monitoring</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Real-time UAT progress tracking and team workload
          </p>
        </div>
        
        {/* Checklist Selector */}
        {checklists.length > 0 && (
          <div className="w-80">
            <Select value={selectedChecklistId} onValueChange={setSelectedChecklistId}>
              <SelectTrigger>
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
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin mb-2" />
          <p className="text-sm">Loading progress data…</p>
        </div>
      ) : checklists.length === 0 ? (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="pt-6 pb-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-amber-900">No Active Checklists</p>
                <p className="text-xs text-amber-700 mt-1">
                  There are no active UAT checklists to monitor. Finalize a draft checklist to
                  start tracking progress.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          {error && (
            <Card className="border-rose-200 bg-rose-50">
              <CardContent className="pt-4 pb-4">
                <p className="text-sm text-rose-700">{error}</p>
              </CardContent>
            </Card>
          )}

          {/* Overall Stats */}
          {overallStats && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              {[
                { label: "Total Items", value: overallStats.total, icon: ClipboardList, color: "text-blue-600", bg: "bg-blue-50" },
                { label: "Completed", value: overallStats.completed, icon: CheckCircle2, color: "text-emerald-600", bg: "bg-emerald-50" },
                { label: "In Progress", value: overallStats.inProgress, icon: CircleDot, color: "text-blue-600", bg: "bg-blue-50" },
                { label: "At Risk", value: overallStats.atRisk, icon: AlertTriangle, color: "text-amber-600", bg: "bg-amber-50" },
                { label: "Completion", value: `${overallStats.completion}%`, icon: TrendingUp, color: "text-violet-600", bg: "bg-violet-50" },
              ].map((stat) => (
                <Card key={stat.label} className="stat-card-accent">
                  <CardContent className="pt-4 pb-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs text-muted-foreground font-medium">{stat.label}</p>
                        <p className="text-2xl font-bold mt-1">{stat.value}</p>
                      </div>
                      <div className={`h-10 w-10 rounded-lg ${stat.bg} flex items-center justify-center`}>
                        <stat.icon className={`h-5 w-5 ${stat.color}`} />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Progress Visualization */}
          {progress && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  {progress.releaseName} — Status Breakdown
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Overall Progress Bar */}
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium">Overall Completion</span>
                    <span className="font-bold text-primary">{progress.progress.percentComplete}%</span>
                  </div>
                  <Progress value={progress.progress.percentComplete} className="h-3" />
                </div>

                {/* Status Breakdown */}
                <div className="grid grid-cols-5 gap-3">
                  {[
                    { label: "Completed", value: progress.progress.completed, icon: CheckCircle2, color: "text-emerald-600", bg: "bg-emerald-50" },
                    { label: "In Progress", value: progress.progress.in_progress, icon: CircleDot, color: "text-blue-600", bg: "bg-blue-50" },
                    { label: "Pending", value: progress.progress.pending, icon: Clock, color: "text-slate-500", bg: "bg-slate-50" },
                    { label: "Blocked", value: progress.progress.blocked, icon: AlertTriangle, color: "text-amber-600", bg: "bg-amber-50" },
                    { label: "Issues", value: progress.progress.issue_raised, icon: Bug, color: "text-rose-600", bg: "bg-rose-50" },
                  ].map((status) => (
                    <div key={status.label} className={`text-center rounded-lg ${status.bg} p-4`}>
                      <status.icon className={`h-5 w-5 mx-auto mb-2 ${status.color}`} />
                      <p className="text-2xl font-bold">{status.value}</p>
                      <p className="text-xs text-muted-foreground mt-1">{status.label}</p>
                    </div>
                  ))}
                </div>

                {/* Visual Bar Chart */}
                <div className="space-y-2">
                  <p className="text-sm font-medium">Status Distribution</p>
                  <div className="flex h-8 rounded-lg overflow-hidden">
                    {progress.progress.completed > 0 && (
                      <div
                        className={`${getStatusColor("completed")} flex items-center justify-center text-xs text-white font-medium`}
                        style={{ width: `${(progress.progress.completed / progress.progress.total) * 100}%` }}
                      >
                        {progress.progress.completed}
                      </div>
                    )}
                    {progress.progress.in_progress > 0 && (
                      <div
                        className={`${getStatusColor("in_progress")} flex items-center justify-center text-xs text-white font-medium`}
                        style={{ width: `${(progress.progress.in_progress / progress.progress.total) * 100}%` }}
                      >
                        {progress.progress.in_progress}
                      </div>
                    )}
                    {progress.progress.pending > 0 && (
                      <div
                        className={`${getStatusColor("pending")} flex items-center justify-center text-xs text-white font-medium`}
                        style={{ width: `${(progress.progress.pending / progress.progress.total) * 100}%` }}
                      >
                        {progress.progress.pending}
                      </div>
                    )}
                    {progress.progress.blocked > 0 && (
                      <div
                        className={`${getStatusColor("blocked")} flex items-center justify-center text-xs text-white font-medium`}
                        style={{ width: `${(progress.progress.blocked / progress.progress.total) * 100}%` }}
                      >
                        {progress.progress.blocked}
                      </div>
                    )}
                    {progress.progress.issue_raised > 0 && (
                      <div
                        className={`${getStatusColor("issue_raised")} flex items-center justify-center text-xs text-white font-medium`}
                        style={{ width: `${(progress.progress.issue_raised / progress.progress.total) * 100}%` }}
                      >
                        {progress.progress.issue_raised}
                      </div>
                    )}
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="flex gap-3 pt-2">
                  <Button
                    variant="outline"
                    onClick={() => navigate(`/checklist/${progress.checklistId}/review`)}
                  >
                    <Eye className="h-4 w-4 mr-2" />
                    View Checklist Details
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Team Workload Section */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                Team Workload Distribution
              </CardTitle>
            </CardHeader>
            <CardContent>
              {workloadData.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <Users className="h-12 w-12 mb-3 opacity-20" />
                  <p className="font-medium">No Assignment Data</p>
                  <p className="text-xs mt-1">
                    Workload data will appear once items are assigned to business users.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {workloadData.map((user) => (
                    <div key={user.userId} className="flex items-center justify-between p-3 rounded-lg border">
                      <div className="flex-1">
                        <p className="font-medium text-sm">{user.displayName || user.email}</p>
                        <p className="text-xs text-muted-foreground">{user.email}</p>
                      </div>
                      <div className="flex items-center gap-4 text-sm">
                        <div className="text-center">
                          <p className="font-bold text-lg">{user.assignedCount}</p>
                          <p className="text-xs text-muted-foreground">Assigned</p>
                        </div>
                        <div className="text-center">
                          <p className="font-bold text-lg text-emerald-600">{user.completedCount}</p>
                          <p className="text-xs text-muted-foreground">Done</p>
                        </div>
                        <div className="text-center">
                          <p className="font-bold text-lg text-amber-600">{user.overdueCount}</p>
                          <p className="text-xs text-muted-foreground">Overdue</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Info Note */}
          <Card className="bg-muted/30 border-dashed">
            <CardContent className="py-4">
              <div className="flex items-start gap-3">
                <BarChart3 className="h-5 w-5 text-muted-foreground mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium">Real-Time Progress Tracking</p>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                    This dashboard updates in real-time as business users complete their assigned
                    tasks. Use the checklist selector above to switch between different active
                    UAT cycles. Items marked as blocked or with raised issues require your attention.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
