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
    color: "text-blue-600",
    bg: "bg-blue-50",
    href: "/dashboard/admin/users",
  },
  {
    title: "Roles & Permissions",
    description: "Configure role assignments and access control",
    icon: ShieldCheck,
    color: "text-violet-600",
    bg: "bg-violet-50",
    href: "/dashboard/admin/users", // Placeholder - same as user management for now
  },
  {
    title: "Platform Analytics",
    description: "View platform-wide usage and UAT metrics",
    icon: BarChart3,
    color: "text-emerald-600",
    bg: "bg-emerald-50",
    href: "/dashboard/admin", // Placeholder - stays on dashboard
  },
  {
    title: "Integrations",
    description: "Manage Jira, Gemini AI, and Brevo connections",
    icon: Plug,
    color: "text-amber-600",
    bg: "bg-amber-50",
    href: "/dashboard/admin/integrations",
  },
  {
    title: "Audit Log",
    description: "Review full system activity and change history",
    icon: ScrollText,
    color: "text-rose-600",
    bg: "bg-rose-50",
    href: "/dashboard/admin/audit-log",
  },
  {
    title: "System Settings",
    description: "Configure integrations, API keys & notifications",
    icon: Settings,
    color: "text-slate-600",
    bg: "bg-slate-50",
    href: "/dashboard/admin/integrations", // Placeholder - goes to integrations
  },
];

export function AdminDashboard() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [totalUsers, setTotalUsers] = useState<string>("—");
  const [activeChecklists, setActiveChecklists] = useState<string>("—");
  const [auditEvents, setAuditEvents] = useState<string>("—");
  const [healthStatus, setHealthStatus] = useState<string>("Checking...");

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const [statsRes, healthRes] = await Promise.allSettled([
          api.getAdminStats(),
          api.getHealth()
        ]);

        if (statsRes.status === "fulfilled" && statsRes.value.success) {
          const stats = statsRes.value.data;
          setTotalUsers(stats.totalUsers.toString());
          setActiveChecklists(stats.activeChecklists.toString());
          setAuditEvents(stats.auditEvents.toString());
        }
        
        if (healthRes.status === "fulfilled") {
          setHealthStatus("OK");
        } else {
          setHealthStatus("Degraded");
        }
      } catch (err) {
        console.error("Failed to fetch dashboard stats", err);
      }
    };

    fetchStats();
  }, []);

  const stats = [
    { label: "Total Users",       value: totalUsers, icon: Users,    color: "text-blue-600",   bg: "bg-blue-50" },
    { label: "Active Checklists", value: activeChecklists, icon: Activity,  color: "text-violet-600", bg: "bg-violet-50" },
    { label: "System Health",     value: healthStatus, icon: Cpu,       color: healthStatus === 'OK' ? "text-emerald-600" : "text-rose-600", bg: healthStatus === 'OK' ? "bg-emerald-50" : "bg-rose-50" },
    { label: "Audit Events",      value: auditEvents, icon: ScrollText,color: "text-amber-600",  bg: "bg-amber-50" },
  ];

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div>
        <p className="text-sm text-muted-foreground">{greeting()}</p>
        <h2 className="text-2xl font-bold mt-0.5">
          {profile?.displayName || profile?.email?.split("@")[0]}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Full system control — admin view
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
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

      {/* Quick actions */}
      <div>
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
          Quick Actions
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {quickActions.map((action) => (
            <Card
              key={action.title}
              className="group cursor-pointer hover:shadow-md transition-all duration-200 hover:-translate-y-0.5"
              onClick={() => navigate(action.href)}
            >
              <CardContent className="pt-5 pb-5">
                <div className="flex items-start gap-4">
                  <div className={`h-10 w-10 rounded-lg ${action.bg} flex items-center justify-center shrink-0`}>
                    <action.icon className={`h-5 w-5 ${action.color}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm">{action.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
                      {action.description}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity mt-0.5" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* System status */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">System Status</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {[
            { name: "Firebase Auth",  status: "Operational" },
            { name: "PostgreSQL DB",  status: "Operational" },
            { name: "Redis Cache",    status: "Operational" },
            { name: "Gemini AI",      status: "Operational" },
            { name: "Jira Sync",      status: "Check Config" },
            { name: "Brevo Email",    status: "Operational" },
          ].map((svc) => (
            <div key={svc.name} className="flex items-center justify-between py-1">
              <span className="text-sm">{svc.name}</span>
              <Badge
                variant={svc.status === "Operational" ? "secondary" : "outline"}
                className={
                  svc.status === "Operational"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                    : "bg-amber-50 text-amber-700 border-amber-100"
                }
              >
                {svc.status}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
