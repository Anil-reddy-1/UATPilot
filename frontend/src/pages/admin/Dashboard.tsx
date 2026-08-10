import { useState, useEffect } from "react";
import { api } from "../../utils/api";
import { useAuth } from "../../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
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


  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <PageHeader
        greeting={greeting()}
        title={profile?.displayName || profile?.email?.split("@")[0] || "Admin"}
        description="Full system control — admin view"
      />

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Users"
          value={totalUsers}
          icon={Users}
          iconColor="text-blue-600"
          iconBg="bg-blue-50"
        />
        <StatCard
          label="Active Checklists"
          value={activeChecklists}
          icon={Activity}
          iconColor="text-violet-600"
          iconBg="bg-violet-50"
        />
        <StatCard
          label="System Health"
          value={healthStatus}
          icon={Cpu}
          iconColor={healthStatus === 'OK' ? "text-emerald-600" : "text-rose-600"}
          iconBg={healthStatus === 'OK' ? "bg-emerald-50" : "bg-rose-50"}
        />
        <StatCard
          label="Audit Events"
          value={auditEvents}
          icon={ScrollText}
          iconColor="text-amber-600"
          iconBg="bg-amber-50"
        />
      </div>

      {/* Quick actions */}
      <div>
        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">
          Quick Actions
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {quickActions.map((action, index) => (
            <Card
              key={action.title}
              className="group cursor-pointer transition-all duration-200 hover:shadow-md hover:-translate-y-1 stagger-item"
              style={{ animationDelay: `${index * 0.05}s` }}
              onClick={() => navigate(action.href)}
            >
              <CardContent className="pt-5 pb-5">
                <div className="flex items-start gap-4">
                  <div className={`h-11 w-11 rounded-lg ${action.bg} flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110`}>
                    <action.icon className={`h-5 w-5 ${action.color}`} strokeWidth={2} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm mb-1">{action.title}</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {action.description}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0 mt-0.5" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* System status */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base flex items-center gap-2">
            <Cpu className="h-4 w-4 text-primary" />
            System Status
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[
              { name: "Firebase Auth",  status: "Operational", variant: "success" as const },
              { name: "PostgreSQL DB",  status: "Operational", variant: "success" as const },
              { name: "Redis Cache",    status: "Operational", variant: "success" as const },
              { name: "Gemini AI",      status: "Operational", variant: "success" as const },
              { name: "Jira Sync",      status: "Check Config", variant: "warning" as const },
              { name: "Brevo Email",    status: "Operational", variant: "success" as const },
            ].map((svc) => (
              <div key={svc.name} className="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-muted/30 transition-colors">
                <span className="text-sm font-medium">{svc.name}</span>
                <StatusBadge
                  status={svc.status}
                  variant={svc.variant}
                />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
