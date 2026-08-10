import { useState, useEffect } from "react";
import { api } from "../../utils/api";
import { useAuth } from "../../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Users,
  ShieldCheck,
  Settings,
  BarChart3,
  Plug,
  ScrollText,
  ChevronRight,
  Activity,
  Cpu,
  TrendingUp,
} from "lucide-react";

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

const quickActions = [
  {
    title: "User Management",
    description: "Manage all platform users and their roles",
    icon: Users,
    iconColor: "text-blue-600 dark:text-blue-400",
    iconBg: "bg-blue-50 dark:bg-blue-900/30",
    href: "/dashboard/admin/users",
  },
  {
    title: "Roles & Permissions",
    description: "Configure role assignments and access control",
    icon: ShieldCheck,
    iconColor: "text-violet-600 dark:text-violet-400",
    iconBg: "bg-violet-50 dark:bg-violet-900/30",
    href: "/dashboard/admin/users",
  },
  {
    title: "Platform Analytics",
    description: "View platform-wide usage and UAT metrics",
    icon: BarChart3,
    iconColor: "text-emerald-600 dark:text-emerald-400",
    iconBg: "bg-emerald-50 dark:bg-emerald-900/30",
    href: "/dashboard/admin",
  },
  {
    title: "Integrations",
    description: "Manage Jira, Gemini AI, and Brevo connections",
    icon: Plug,
    iconColor: "text-amber-600 dark:text-amber-400",
    iconBg: "bg-amber-50 dark:bg-amber-900/30",
    href: "/dashboard/admin/integrations",
  },
  {
    title: "Audit Log",
    description: "Review full system activity and change history",
    icon: ScrollText,
    iconColor: "text-rose-600 dark:text-rose-400",
    iconBg: "bg-rose-50 dark:bg-rose-900/30",
    href: "/dashboard/admin/audit-log",
  },
  {
    title: "System Settings",
    description: "Configure integrations, API keys & notifications",
    icon: Settings,
    iconColor: "text-slate-600 dark:text-slate-400",
    iconBg: "bg-slate-50 dark:bg-slate-800/50",
    href: "/dashboard/admin/integrations",
  },
];

const SERVICES = [
  { name: "Firebase Auth",  status: "Operational" },
  { name: "PostgreSQL DB",  status: "Operational" },
  { name: "Redis Cache",    status: "Operational" },
  { name: "Gemini AI",      status: "Operational" },
  { name: "Jira Sync",      status: "Check Config" },
  { name: "Brevo Email",    status: "Operational" },
];

export function AdminDashboard() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [totalUsers, setTotalUsers] = useState<string>("—");
  const [activeChecklists, setActiveChecklists] = useState<string>("—");
  const [auditEvents, setAuditEvents] = useState<string>("—");
  const [healthStatus, setHealthStatus] = useState<string>("Checking…");

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const [statsRes, healthRes] = await Promise.allSettled([
          api.getAdminStats(),
          api.getHealth(),
        ]);

        if (statsRes.status === "fulfilled" && statsRes.value.success) {
          const s = statsRes.value.data;
          setTotalUsers(s.totalUsers.toString());
          setActiveChecklists(s.activeChecklists.toString());
          setAuditEvents(s.auditEvents.toString());
        }

        setHealthStatus(healthRes.status === "fulfilled" ? "Healthy" : "Degraded");
      } catch (err) {
        console.error("Failed to fetch dashboard stats", err);
      }
    };
    fetchStats();
  }, []);

  const isHealthy = healthStatus === "Healthy";

  const stats = [
    {
      label: "Total Users",
      value: totalUsers,
      icon: Users,
      iconColor: "text-blue-600 dark:text-blue-400",
      iconBg: "bg-blue-50 dark:bg-blue-900/30",
      trend: null,
    },
    {
      label: "Active Checklists",
      value: activeChecklists,
      icon: Activity,
      iconColor: "text-violet-600 dark:text-violet-400",
      iconBg: "bg-violet-50 dark:bg-violet-900/30",
      trend: null,
    },
    {
      label: "System Health",
      value: healthStatus,
      icon: Cpu,
      iconColor: isHealthy ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400",
      iconBg: isHealthy ? "bg-emerald-50 dark:bg-emerald-900/30" : "bg-rose-50 dark:bg-rose-900/30",
      trend: null,
    },
    {
      label: "Audit Events",
      value: auditEvents,
      icon: TrendingUp,
      iconColor: "text-amber-600 dark:text-amber-400",
      iconBg: "bg-amber-50 dark:bg-amber-900/30",
      trend: null,
    },
  ];

  return (
    <div className="p-5 sm:p-6 space-y-6 max-w-6xl mx-auto">
      {/* ── Page header ── */}
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{greeting()},</p>
          <h2 className="text-xl sm:text-2xl font-bold mt-0.5 tracking-tight">
            {profile?.displayName || profile?.email?.split("@")[0]}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Full system control — admin view
          </p>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border bg-card text-xs font-medium text-muted-foreground shrink-0">
          <span className="status-dot status-dot-green" />
          All systems operational
        </div>
      </div>

      {/* ── Stat cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {stats.map((s) => (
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

      {/* ── Quick actions ── */}
      <div>
        <h3 className="section-label mb-3">Quick Actions</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {quickActions.map((action) => (
            <Card
              key={action.title}
              className="group cursor-pointer card-hover border-border/60"
              onClick={() => navigate(action.href)}
            >
              <CardContent className="pt-5 pb-5 px-5">
                <div className="flex items-start gap-3.5">
                  <div className={`h-10 w-10 rounded-xl ${action.iconBg} flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110`}>
                    <action.icon className={`h-5 w-5 ${action.iconColor}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm leading-none">{action.title}</p>
                    <p className="text-xs text-muted-foreground mt-1.5 leading-snug">
                      {action.description}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground/40 opacity-0 group-hover:opacity-100 transition-all duration-150 translate-x-0 group-hover:translate-x-0.5 mt-0.5 shrink-0" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* ── System status ── */}
      <Card className="border-border/60">
        <CardHeader className="pb-3 pt-5 px-5">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            Service Status
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <div className="divide-y divide-border/50">
            {SERVICES.map((svc) => {
              const isOk = svc.status === "Operational";
              return (
                <div key={svc.name} className="flex items-center justify-between py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className={`status-dot ${isOk ? "status-dot-green" : "status-dot-amber"}`} />
                    <span className="text-sm">{svc.name}</span>
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      isOk
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-400 dark:border-emerald-800"
                        : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-800"
                    }
                  >
                    {svc.status}
                  </Badge>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
