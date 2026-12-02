import { useState, useEffect, useCallback } from "react";
import { useProjectFilter } from "@/context/ProjectFilterContext";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/utils/api";
import { errorMessage } from "@/lib/errors";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { LoadingState } from "@/components/ui/loading-state";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { InfoCard } from "@/components/ui/info-card";
import {
  BarChart3,
  CheckSquare,
  Eye,
  TrendingUp,
  AlertTriangle,
  Bug,
  CheckCircle2,
  Clock,
} from "lucide-react";

interface Checklist {
  id: string;
  releaseName: string;
  status: "draft" | "active" | "archived";
  createdAt: string;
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
  checklist: Checklist;
  progress: ProgressData;
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export function BusinessOwnerDashboard() {
  const { profile } = useAuth();
  const [checklists, setChecklists] = useState<ChecklistProgress[]>([]);
  const [stats, setStats] = useState({ activeReleases: 0, avgCompletion: 0, pendingApprovals: 0, openIssues: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const { selectedProjectId } = useProjectFilter();

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      
      // Fetch all active checklists with progress data
      const checklistsResponse = await api.getChecklists({ status: "active", limit: 50, project_id: selectedProjectId });
      const activeChecklists: Checklist[] = checklistsResponse.data || [];
      
      // Fetch progress for every checklist in parallel (was one request at a time)
      const results = await Promise.allSettled(
        activeChecklists.map((checklist) => api.getChecklistProgress(checklist.id))
      );
      const checklistsData: ChecklistProgress[] = [];
      results.forEach((r, i) => {
        const checklist = activeChecklists[i];
        if (r.status === "fulfilled") {
          checklistsData.push({
            checklist: {
              id: checklist.id,
              releaseName: checklist.releaseName,
              status: checklist.status,
              createdAt: checklist.createdAt,
            },
            progress: r.value.data.progress,
          });
        }
      });

      setChecklists(checklistsData);

      const statsRes = await api.getBusinessOwnerStats(selectedProjectId);
      if (statsRes.success) {
        setStats(statsRes.data);
      }
    } catch (error) {
      setError(errorMessage(error, "Failed to load dashboard data"));
      setChecklists([]);
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId]);

  // Loads start a microtask after the effect, so no state is set synchronously inside it.
  useEffect(() => {
    void Promise.resolve().then(fetchData);
  }, [fetchData]);

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <PageHeader
        greeting={greeting()}
        title={profile?.displayName || profile?.email?.split("@")[0] || "Business Owner"}
        description="Oversee UAT progress and sign-off readiness"
      />

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Active Releases"
          value={stats.activeReleases}
          icon={BarChart3}
          iconColor="text-blue-600"
          iconBg="bg-blue-50"
        />
        <StatCard
          label="Avg. Completion"
          value={`${stats.avgCompletion}%`}
          icon={TrendingUp}
          iconColor="text-violet-600"
          iconBg="bg-violet-50"
        />
        <StatCard
          label="Pending Approvals"
          value={stats.pendingApprovals}
          icon={CheckSquare}
          iconColor="text-emerald-600"
          iconBg="bg-emerald-50"
        />
        <StatCard
          label="Open Issues"
          value={stats.openIssues}
          icon={Bug}
          iconColor="text-rose-600"
          iconBg="bg-rose-50"
        />
      </div>

      {error && (
        <ErrorState message={error} onRetry={fetchData} />
      )}

      {/* Progress overview */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-primary" />
            <CardTitle className="text-base">Active Checklists — Progress Overview</CardTitle>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Read-only view. Your role focuses on final sign-off and approval.
          </p>
        </CardHeader>
        <CardContent>
          {loading ? (
            <LoadingState message="Loading progress…" />
          ) : checklists.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="No active UAT checklists"
              description="Progress tracking will appear once PM/BA finalizes checklists."
            />
          ) : (
            <div className="space-y-5">
              {checklists.map((item, index) => (
                <div 
                  key={item.checklist.id} 
                  className="rounded-lg border p-5 space-y-4 hover:bg-muted/30 transition-colors stagger-item"
                  style={{ animationDelay: `${index * 0.05}s` }}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-semibold text-base">{item.checklist.releaseName}</h4>
                      <p className="text-xs text-muted-foreground mt-1">
                        Created {new Date(item.checklist.createdAt).toLocaleDateString("en-US", { 
                          year: "numeric", 
                          month: "short", 
                          day: "numeric" 
                        })}
                      </p>
                    </div>
                    <StatusBadge
                      status={item.checklist.status}
                      variant="success"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="font-medium">Overall Completion</span>
                      <span className="font-bold text-primary">{item.progress.percentComplete}%</span>
                    </div>
                    <Progress value={item.progress.percentComplete} className="h-2.5" />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    {[
                      { label: "Completed",  value: item.progress.completed,    icon: CheckCircle2, color: "text-emerald-600", bg: "bg-emerald-50" },
                      { label: "In Progress", value: item.progress.in_progress,  icon: Clock,        color: "text-blue-600", bg: "bg-blue-50" },
                      { label: "Pending",     value: item.progress.pending,      icon: Clock,        color: "text-slate-500", bg: "bg-slate-50" },
                      { label: "Blocked",     value: item.progress.blocked,      icon: AlertTriangle,color: "text-amber-600", bg: "bg-amber-50" },
                      { label: "Issues",      value: item.progress.issue_raised, icon: Bug,          color: "text-rose-600", bg: "bg-rose-50" },
                    ].map((s) => (
                      <div key={s.label} className={`text-center rounded-lg ${s.bg} p-3 transition-transform hover:scale-105`}>
                        <s.icon className={`h-4 w-4 mx-auto mb-1.5 ${s.color}`} strokeWidth={2} />
                        <p className="text-xl font-bold">{s.value}</p>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wide font-medium">{s.label}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Info */}
      <InfoCard
        icon={Eye}
        title="Read-Only View"
        description="As a Business Owner, you can view progress but cannot modify checklist items. Your role focuses on final sign-off and approval decisions once testing is complete."
      />
    </div>
  );
}
