import { useState, useEffect, useCallback } from "react";
import { useProjectFilter } from "@/context/ProjectFilterContext";
import { useAuth, displayNameOf } from "@/context/AuthContext";
import { api } from "@/utils/api";
import { errorMessage } from "@/lib/errors";
import { ROLE_THEMES } from "@/lib/roleTheme";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SegmentedBar } from "@/components/ui/segmented-bar";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { LoadingState } from "@/components/ui/loading-state";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import {
  BarChart3,
  CheckSquare,
  TrendingUp,
  Bug,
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
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        greeting={greeting()}
        badge={
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ROLE_THEMES.business_owner.badgeClass}`}>
            <span className={`size-1.5 rounded-full ${ROLE_THEMES.business_owner.dotClass}`} aria-hidden />
            Business Owner · Final Approval
          </span>
        }
        title={displayNameOf(profile, "Business Owner")}
        description="Oversee UAT progress and sign-off readiness"
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Active releases" value={stats.activeReleases} icon={BarChart3} tone="info" />
        <StatCard label="Avg. completion" value={`${stats.avgCompletion}%`} icon={TrendingUp} tone="brand" />
        <StatCard label="Pending approvals" value={stats.pendingApprovals} icon={CheckSquare} tone="signoff" />
        <StatCard label="Open issues" value={stats.openIssues} icon={Bug} tone="danger" />
      </div>

      {error && (
        <ErrorState message={error} onRetry={fetchData} />
      )}

      <Card>
        <CardHeader>
          <CardTitle>Active checklists</CardTitle>
          <CardDescription>
            Read-only view. Your role focuses on final sign-off and approval.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          {loading ? (
            <LoadingState message="Loading progress…" />
          ) : checklists.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="No active UAT checklists"
              description="Progress tracking will appear once PM/BA finalizes checklists."
            />
          ) : (
            <ul className="divide-y border-t">
              {checklists.map((item) => (
                <li key={item.checklist.id} className="space-y-3 px-4 py-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-foreground">{item.checklist.releaseName}</h3>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Created {new Date(item.checklist.createdAt).toLocaleDateString("en-US", {
                          year: "numeric",
                          month: "short",
                          day: "numeric"
                        })}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-sm text-muted-foreground">
                        <span className="tabular font-semibold text-foreground">{item.progress.percentComplete}%</span> complete
                      </span>
                      <StatusBadge status={item.checklist.status} />
                    </div>
                  </div>
                  <SegmentedBar
                    counts={{
                      completed: item.progress.completed,
                      in_progress: item.progress.in_progress,
                      blocked: item.progress.blocked,
                      issue_raised: item.progress.issue_raised,
                      pending: item.progress.pending,
                    }}
                    showLegend
                  />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
