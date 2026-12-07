import { useState, useEffect } from "react";
import { api } from "../../utils/api";
import { useAuth, displayNameOf } from "../../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { ROLE_THEMES } from "@/lib/roleTheme";
import {
  Users,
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
    title: "User management",
    description: "Manage all platform users and their roles",
    icon: Users,
    href: "/dashboard/admin/users",
  },
  {
    title: "Integrations",
    description: "Manage Jira, Gemini AI, and Brevo connections",
    icon: Plug,
    href: "/dashboard/admin/integrations",
  },
  {
    title: "Audit log",
    description: "Review full system activity and change history",
    icon: ScrollText,
    href: "/dashboard/admin/audit-log",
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


  const healthTone = healthStatus === "OK" ? "success" : healthStatus === "Degraded" ? "danger" : "neutral";

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        greeting={greeting()}
        badge={
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ROLE_THEMES.admin.badgeClass}`}>
            <span className={`size-1.5 rounded-full ${ROLE_THEMES.admin.dotClass}`} aria-hidden />
            Admin · System Control
          </span>
        }
        title={displayNameOf(profile, "Admin")}
        description="Full system control — admin view"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total users" value={totalUsers} icon={Users} tone="brand" />
        <StatCard label="Active checklists" value={activeChecklists} icon={Activity} tone="info" />
        <StatCard label="System health" value={healthStatus} icon={Cpu} tone={healthTone} />
        <StatCard label="Audit events" value={auditEvents} icon={ScrollText} tone="neutral" />
      </div>

      <section aria-labelledby="quick-actions" className="space-y-3">
        <h2 id="quick-actions" className="text-[15px] font-semibold text-foreground">
          Quick actions
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {quickActions.map((action) => (
            <button
              key={action.title}
              type="button"
              onClick={() => navigate(action.href)}
              className="group flex items-start gap-4 rounded-xl border bg-card p-4 text-left shadow-xs transition-[border-color,box-shadow] duration-150 hover:border-foreground/15 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                <action.icon className="size-5" strokeWidth={2} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="mb-1 block text-sm font-semibold text-foreground">{action.title}</span>
                <span className="block text-sm leading-relaxed text-muted-foreground">{action.description}</span>
              </span>
              <ChevronRight
                className="mt-0.5 size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                aria-hidden
              />
            </button>
          ))}
        </div>
      </section>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-[15px] font-semibold">
            <Cpu className="size-4 text-primary" aria-hidden />
            System status
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {[
              { name: "Firebase Auth", status: "Operational", variant: "success" as const },
              { name: "PostgreSQL DB", status: "Operational", variant: "success" as const },
              { name: "Redis cache", status: "Operational", variant: "success" as const },
              { name: "Gemini AI", status: "Operational", variant: "success" as const },
              { name: "Jira sync", status: "Check config", variant: "warning" as const },
              { name: "Brevo email", status: "Operational", variant: "success" as const },
            ].map((svc) => (
              <li key={svc.name} className="flex items-center justify-between py-2.5">
                <span className="text-sm font-medium text-foreground">{svc.name}</span>
                <StatusBadge status={svc.status} variant={svc.variant} />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
