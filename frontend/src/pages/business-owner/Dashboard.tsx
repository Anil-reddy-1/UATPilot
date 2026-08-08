import { useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/utils/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  BarChart3,
  CheckSquare,
  Loader2,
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

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError("");
      
      // Fetch all active checklists with progress data
      const checklistsResponse = await api.getChecklists({ status: "active", limit: 50 });
      const activeChecklists = checklistsResponse.data || [];
      
      // For each checklist, fetch its progress
      const checklistsData: ChecklistProgress[] = [];
      
      for (const checklist of activeChecklists) {
        try {
          const progressResponse = await api.getChecklistProgress(checklist.id);
          checklistsData.push({
            checklist: {
              id: checklist.id,
              releaseName: checklist.releaseName,
              status: checklist.status,
              createdAt: checklist.createdAt,
            },
            progress: progressResponse.data.progress,
          });
        } catch (err) {
          console.error(`Failed to fetch progress for checklist ${checklist.id}:`, err);
        }
      }
      
      setChecklists(checklistsData);
      
      const statsRes = await api.getBusinessOwnerStats();
      if (statsRes.success) {
        setStats(statsRes.data);
      }
    } catch (error: any) {
      setError(error.message || "Failed to load dashboard data");
      setChecklists([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div>
        <p className="text-sm text-muted-foreground">{greeting()}</p>
        <h2 className="text-2xl font-bold mt-0.5">
          {profile?.displayName || profile?.email?.split("@")[0]}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Oversee UAT progress and sign-off readiness</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Active Releases",   value: stats.activeReleases, icon: BarChart3,     color: "text-blue-600",   bg: "bg-blue-50" },
          { label: "Avg. Completion",    value: `${stats.avgCompletion}%`, icon: TrendingUp,    color: "text-violet-600", bg: "bg-violet-50" },
          { label: "Pending Approvals",  value: stats.pendingApprovals, icon: CheckSquare,   color: "text-emerald-600",bg: "bg-emerald-50" },
          { label: "Open Issues",        value: stats.openIssues,       icon: Bug,            color: "text-rose-600",   bg: "bg-rose-50" },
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

      {/* Progress overview */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Eye className="h-4 w-4 text-primary" /> Active Checklists — Progress Overview
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            Read-only view. Your role focuses on final sign-off and approval.
          </p>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin mb-2" />
              <p className="text-sm">Loading progress…</p>
            </div>
          ) : checklists.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <BarChart3 className="h-12 w-12 mb-3 opacity-20" />
              <p className="font-medium">No active UAT checklists</p>
              <p className="text-xs mt-1">Progress tracking will appear once PM/BA finalizes checklists.</p>
            </div>
          ) : (
            <div className="space-y-5">
              {checklists.map((item) => (
                <div key={item.checklist.id} className="rounded-lg border p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-semibold">{item.checklist.releaseName}</h4>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Created {new Date(item.checklist.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <Badge variant="secondary" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                      {item.checklist.status}
                    </Badge>
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="font-medium">Completion</span>
                      <span className="font-bold text-primary">{item.progress.percentComplete}%</span>
                    </div>
                    <Progress value={item.progress.percentComplete} className="h-2.5" />
                  </div>

                  <div className="grid grid-cols-5 gap-3">
                    {[
                      { label: "Completed",  value: item.progress.completed,    icon: CheckCircle2, color: "text-emerald-600" },
                      { label: "In Progress", value: item.progress.in_progress,  icon: Clock,        color: "text-blue-600" },
                      { label: "Pending",     value: item.progress.pending,      icon: Clock,        color: "text-slate-500" },
                      { label: "Blocked",     value: item.progress.blocked,      icon: AlertTriangle,color: "text-amber-600" },
                      { label: "Issues",      value: item.progress.issue_raised, icon: Bug,          color: "text-rose-600" },
                    ].map((s) => (
                      <div key={s.label} className="text-center rounded-lg bg-muted/50 p-2.5">
                        <s.icon className={`h-4 w-4 mx-auto mb-1 ${s.color}`} />
                        <p className="text-lg font-bold">{s.value}</p>
                        <p className="text-[10px] text-muted-foreground">{s.label}</p>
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
      <Card className="bg-muted/30 border-dashed">
        <CardContent className="py-4">
          <div className="flex items-start gap-3">
            <Eye className="h-5 w-5 text-muted-foreground mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium">Read-Only View</p>
              <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                As a Business Owner, you can view progress but cannot modify checklist items. 
                Your role focuses on final sign-off and approval decisions once testing is complete.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
