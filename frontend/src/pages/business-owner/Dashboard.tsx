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
  Info,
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

function getProgressColor(pct: number) {
  if (pct >= 80) return "text-emerald-600 dark:text-emerald-400";
  if (pct >= 50) return "text-blue-600 dark:text-blue-400";
  if (pct >= 25) return "text-amber-600 dark:text-amber-400";
  return "text-rose-600 dark:text-rose-400";
}

function getProgressBarClass(pct: number) {
  if (pct >= 80) return "[&>div]:bg-emerald-500";
  if (pct >= 50) return "[&>div]:bg-blue-500";
  if (pct >= 25) return "[&>div]:bg-amber-500";
  return "[&>div]:bg-rose-500";
}

export function BusinessOwnerDashboard() {
  const { profile } = useAuth();
  const [checklists, setChecklists] = useState<ChecklistProgress[]>([]);
  const [stats, setStats] = useState({ activeReleases: 0, avgCompletion: 0, pendingApprovals: 0, openIssues: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError("");

      const checklistsResponse = await api.getChecklists({ status: "active", limit: 50 });
      const activeChecklists = checklistsResponse.data || [];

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
      if (statsRes.success) setStats(statsRes.data);
    } catch (error: any) {
      setError(error.message || "Failed to load dashboard data");
      setChecklists([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-5 sm:p-6 space-y-6 max-w-6xl mx-auto">
      {/* ── Page header ── */}
      <div>
        <p className="text-sm text-muted-foreground">{greeting()},</p>
        <h2 className="text-xl sm:text-2xl font-bold mt-0.5 tracking-tight">
          {profile?.displayName || profile?.email?.split("@")[0]}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Oversee UAT progress and sign-off readiness
        </p>
      </div>

      {/* ── Stat cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: "Active Releases",   value: stats.activeReleases,        icon: BarChart3,   iconColor: "text-blue-600 dark:text-blue-400",    iconBg: "bg-blue-50 dark:bg-blue-900/30" },
          { label: "Avg. Completion",   value: `${stats.avgCompletion}%`,   icon: TrendingUp,  iconColor: "text-violet-600 dark:text-violet-400", iconBg: "bg-violet-50 dark:bg-violet-900/30" },
          { label: "Pending Approvals", value: stats.pendingApprovals,       icon: CheckSquare, iconColor: "text-emerald-600 dark:text-emerald-400",iconBg: "bg-emerald-50 dark:bg-emerald-900/30" },
          { label: "Open Issues",       value: stats.openIssues,            icon: Bug,         iconColor: "text-rose-600 dark:text-rose-400",    iconBg: "bg-rose-50 dark:bg-rose-900/30" },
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

      {/* ── Progress overview ── */}
      <Card className="border-border/60">
        <CardHeader className="pb-3 pt-5 px-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Eye className="h-4.5 w-4.5 text-primary" />
                Active Releases — Progress Overview
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-1.5">
                Read-only view. Your role focuses on final sign-off and approval.
              </p>
            </div>
            {!loading && checklists.length > 0 && (
              <Badge variant="secondary" className="text-xs shrink-0">
                {checklists.length} active
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          {loading ? (
            <div className="space-y-6 py-2">
              {[1, 2].map((i) => (
                <div key={i} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="skeleton h-5 w-48" />
                    <div className="skeleton h-6 w-16 rounded-full" />
                  </div>
                  <div className="skeleton h-3 w-full rounded-full" />
                  <div className="grid grid-cols-5 gap-3">
                    {[1, 2, 3, 4, 5].map((j) => (
                      <div key={j} className="skeleton h-16 rounded-lg" />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : checklists.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <div className="h-16 w-16 rounded-2xl bg-muted flex items-center justify-center mb-4">
                <BarChart3 className="h-8 w-8 opacity-25" />
              </div>
              <p className="font-semibold text-sm">No active UAT checklists</p>
              <p className="text-xs mt-1.5 text-center max-w-xs">
                Progress tracking will appear once your PM/BA finalizes and activates checklists.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {checklists.map((item) => {
                const pct = item.progress.percentComplete;
                const colorClass = getProgressColor(pct);
                const barClass = getProgressBarClass(pct);
                return (
                  <div
                    key={item.checklist.id}
                    className="rounded-xl border border-border/60 p-5 space-y-4 hover:border-border transition-colors duration-150"
                  >
                    {/* Release header */}
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h4 className="font-semibold text-[15px] leading-none">{item.checklist.releaseName}</h4>
                        <p className="text-xs text-muted-foreground mt-1.5">
                          Created {new Date(item.checklist.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-400 dark:border-emerald-800 text-xs capitalize"
                      >
                        {item.checklist.status}
                      </Badge>
                    </div>

                    {/* Progress bar */}
                    <div className="space-y-2">
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-muted-foreground text-xs font-medium">
                          Completion — {item.progress.completed} of {item.progress.total} items
                        </span>
                        <span className={`font-bold text-base leading-none ${colorClass}`}>
                          {pct}%
                        </span>
                      </div>
                      <Progress value={pct} className={`h-2.5 bg-muted ${barClass}`} />
                    </div>

                    {/* Status breakdown */}
                    <div className="grid grid-cols-5 gap-2 sm:gap-3">
                      {[
                        { label: "Completed",  value: item.progress.completed,   icon: CheckCircle2, color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-50 dark:bg-emerald-900/20" },
                        { label: "In Progress",value: item.progress.in_progress, icon: Clock,        color: "text-blue-600 dark:text-blue-400",    bg: "bg-blue-50 dark:bg-blue-900/20" },
                        { label: "Pending",    value: item.progress.pending,     icon: Clock,        color: "text-slate-500 dark:text-slate-400",  bg: "bg-slate-50 dark:bg-slate-800/30" },
                        { label: "Blocked",    value: item.progress.blocked,     icon: AlertTriangle,color: "text-amber-600 dark:text-amber-400",  bg: "bg-amber-50 dark:bg-amber-900/20" },
                        { label: "Issues",     value: item.progress.issue_raised,icon: Bug,          color: "text-rose-600 dark:text-rose-400",    bg: "bg-rose-50 dark:bg-rose-900/20" },
                      ].map((s) => (
                        <div
                          key={s.label}
                          className={`${s.bg} rounded-lg p-2.5 sm:p-3 text-center flex flex-col items-center gap-1.5 border border-transparent`}
                        >
                          <s.icon className={`h-4 w-4 ${s.color}`} />
                          <p className={`text-lg sm:text-xl font-bold leading-none ${s.color}`}>{s.value}</p>
                          <p className="text-[10px] text-muted-foreground leading-tight hidden sm:block">{s.label}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Role info card ── */}
      <Card className="border-border/60 bg-muted/20">
        <CardContent className="py-4 px-5">
          <div className="flex items-start gap-3.5">
            <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
              <Info className="h-4 w-4 text-primary" />
            </div>
            <div>
              <p className="text-sm font-semibold">Read-Only View</p>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed max-w-2xl">
                As a Business Owner, you can view progress across all active releases but cannot modify checklist items.
                Your role focuses on final sign-off and approval decisions once testing is complete.
                Navigate to <strong>Sign-offs</strong> to review and approve pending releases.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
