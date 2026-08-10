import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  LayoutDashboard,
  ClipboardList,
  FileText,
  Bug,
  CheckSquare,
  Users,
  ScrollText,
  Plug,
  BarChart3,
  LogOut,
  ChevronUp,
  Bell,
} from "lucide-react";

/* ── Nav items per role ── */
type NavItem = { label: string; icon: React.ElementType; href: string };

const navByRole: Record<string, NavItem[]> = {
  business_user: [
    { label: "Dashboard",    icon: LayoutDashboard, href: "/dashboard/business-user" },
    { label: "My Tasks",     icon: ClipboardList,   href: "/dashboard/business-user" },
    { label: "Notifications",icon: Bell,            href: "/dashboard/business-user/notifications" },
  ],
  pm_ba: [
    { label: "Dashboard",  icon: LayoutDashboard, href: "/dashboard/pm-ba" },
    { label: "Checklists", icon: ClipboardList,   href: "/dashboard/pm-ba/checklists" },
    { label: "Progress",   icon: BarChart3,        href: "/dashboard/pm-ba/progress" },
    { label: "Sign-offs",  icon: CheckSquare,      href: "/dashboard/pm-ba/signoffs" },
    { label: "BRDs",       icon: FileText,         href: "/dashboard/pm-ba" },
    { label: "Issues",     icon: Bug,              href: "/dashboard/pm-ba" },
  ],
  business_owner: [
    { label: "Dashboard",        icon: LayoutDashboard, href: "/dashboard/business-owner" },
    { label: "Progress Overview",icon: BarChart3,        href: "/dashboard/business-owner" },
    { label: "Sign-offs",        icon: CheckSquare,      href: "/dashboard/business-owner/signoffs" },
  ],
  admin: [
    { label: "Dashboard",        icon: LayoutDashboard, href: "/dashboard/admin" },
    { label: "User Management",  icon: Users,           href: "/dashboard/admin/users" },
    { label: "Audit Log",        icon: ScrollText,      href: "/dashboard/admin/audit-log" },
    { label: "Integrations",     icon: Plug,            href: "/dashboard/admin/integrations" },
  ],
};

const roleLabel: Record<string, string> = {
  business_user:  "Business User",
  pm_ba:          "PM / BA",
  business_owner: "Business Owner",
  admin:          "Admin",
};

/* Role badge colours — subtle, professional */
const roleBadgeColor: Record<string, string> = {
  business_user:  "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/20",
  pm_ba:          "bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/20",
  business_owner: "bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/20",
  admin:          "bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/20",
};

function getInitials(email: string | null | undefined, name: string | null | undefined) {
  if (name) {
    const parts = name.trim().split(" ");
    return parts.length >= 2
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : name.slice(0, 2).toUpperCase();
  }
  if (email) return email.slice(0, 2).toUpperCase();
  return "U";
}

/* Page title map */
const titleMap: Record<string, { title: string; subtitle: string }> = {
  "/dashboard/business-user":              { title: "Dashboard",        subtitle: "My assigned tasks" },
  "/dashboard/business-user/notifications":{ title: "Notifications",    subtitle: "Your alerts & updates" },
  "/dashboard/pm-ba":                      { title: "Dashboard",        subtitle: "BRDs, checklists & UAT cycles" },
  "/dashboard/pm-ba/checklists":           { title: "Checklists",       subtitle: "All UAT checklists" },
  "/dashboard/pm-ba/progress":             { title: "Progress",         subtitle: "UAT completion monitoring" },
  "/dashboard/pm-ba/signoffs":             { title: "Sign-offs",        subtitle: "Track approvals" },
  "/dashboard/business-owner":             { title: "Dashboard",        subtitle: "Progress & sign-off overview" },
  "/dashboard/business-owner/signoffs":    { title: "Sign-offs",        subtitle: "Review & approve releases" },
  "/dashboard/admin":                      { title: "Dashboard",        subtitle: "Full system control" },
  "/dashboard/admin/users":               { title: "User Management",  subtitle: "Manage platform users & roles" },
  "/dashboard/admin/audit-log":            { title: "Audit Log",        subtitle: "System activity history" },
  "/dashboard/admin/integrations":         { title: "Integrations",     subtitle: "Jira, Gemini AI & Brevo config" },
  "/unauthorized":                         { title: "Access Denied",    subtitle: "You don't have permission" },
};

/* ── App Sidebar ── */
function AppSidebar() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const role = profile?.role ?? "business_user";
  const navItems = navByRole[role] ?? [];

  return (
    <Sidebar collapsible="icon" variant="sidebar">
      {/* ── Brand header ── */}
      <SidebarHeader className="px-3 py-4">
        <div className="flex items-center gap-2.5">
          {/* Logo image — shown full in expanded sidebar */}
          <img
            src="/logo.png"
            alt="UATPilot"
            className="h-9 w-9 shrink-0 rounded-lg object-contain group-data-[collapsible=icon]:block hidden"
          />
          <div className="group-data-[collapsible=icon]:hidden flex items-center gap-2.5">
            <img
              src="/logo.png"
              alt="UATPilot"
              className="h-10 w-10 object-contain rounded-lg"
            />
            <div>
              <p className="font-extrabold text-[15px] text-sidebar-foreground leading-none tracking-tight">
                UATPilot
              </p>
              <p className="text-[10px] text-sidebar-foreground/45 mt-0.5 leading-none font-medium tracking-wider uppercase">
                Test · Track · Trust
              </p>
            </div>
          </div>
        </div>
      </SidebarHeader>

      <Separator className="bg-sidebar-border/50" />

      {/* ── Navigation ── */}
      <SidebarContent className="pt-3 px-1.5">
        <SidebarGroup>
          <SidebarGroupLabel className="section-label text-sidebar-foreground/40 px-2 mb-1">
            Navigation
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {navItems.map((item) => {
                const isActive = location.pathname === item.href;
                return (
                  <SidebarMenuItem key={item.label}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={item.label}
                      className={[
                        "h-9 rounded-lg transition-all duration-150 font-medium text-[13px]",
                        isActive
                          ? "bg-primary text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/95"
                          : "text-sidebar-foreground/75 hover:text-sidebar-foreground hover:bg-sidebar-accent",
                      ].join(" ")}
                    >
                      <button onClick={() => navigate(item.href)} className="w-full">
                        <item.icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      {/* ── User footer ── */}
      <SidebarFooter className="p-2 border-t border-sidebar-border/40">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex w-full items-center gap-2.5 rounded-lg p-2.5 text-left hover:bg-sidebar-accent transition-colors group">
              <Avatar className="h-8 w-8 shrink-0">
                <AvatarFallback className="bg-primary/25 text-primary-foreground text-xs font-bold">
                  {getInitials(profile?.email, profile?.displayName)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0 group-data-[collapsible=icon]:hidden">
                <p className="text-[13px] font-semibold truncate text-sidebar-foreground leading-tight">
                  {profile?.displayName || profile?.email?.split("@")[0]}
                </p>
                <span className={`inline-block mt-1 px-2 py-0.5 text-[10px] font-semibold rounded-full ${roleBadgeColor[role]}`}>
                  {roleLabel[role]}
                </span>
              </div>
              <ChevronUp className="h-3.5 w-3.5 text-sidebar-foreground/40 shrink-0 group-data-[collapsible=icon]:hidden transition-transform group-hover:text-sidebar-foreground/70" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-56 mb-1">
            <div className="px-3 py-2.5 border-b border-border/60 mb-1">
              <p className="text-sm font-semibold truncate">{profile?.displayName || "User"}</p>
              <p className="text-xs text-muted-foreground truncate mt-0.5">{profile?.email}</p>
            </div>
            <DropdownMenuItem
              className="text-destructive focus:text-destructive gap-2 mx-1 rounded-md"
              onClick={signOut}
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

/* ── Top header bar ── */
function TopBar() {
  const location = useLocation();
  const info = titleMap[location.pathname] ?? {
    title: location.pathname.includes("/review")
      ? "Checklist Review"
      : location.pathname.includes("/signoff")
      ? "Sign-off Review"
      : "UATPilot",
    subtitle: "",
  };

  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-border/60 bg-background/80 backdrop-blur-md px-4 sm:px-6">
      <SidebarTrigger className="text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors h-8 w-8 flex items-center justify-center shrink-0" />
      <Separator orientation="vertical" className="h-5 opacity-50" />
      <div className="flex-1 min-w-0">
        <h1 className="text-sm font-semibold text-foreground leading-none">{info.title}</h1>
        {info.subtitle && (
          <p className="text-[11px] text-muted-foreground mt-0.5 leading-none hidden sm:block">
            {info.subtitle}
          </p>
        )}
      </div>
    </header>
  );
}

/* ── Main Layout ── */
export function DashboardLayout() {
  return (
    <TooltipProvider delayDuration={300}>
      <SidebarProvider defaultOpen={true}>
        <div className="flex min-h-screen w-full bg-background">
          <AppSidebar />
          <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
            <TopBar />
            <main className="flex-1 overflow-auto">
              <div className="page-enter">
                <Outlet />
              </div>
            </main>
          </div>
        </div>
      </SidebarProvider>
    </TooltipProvider>
  );
}
