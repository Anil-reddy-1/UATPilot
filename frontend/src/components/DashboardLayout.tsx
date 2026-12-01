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
  CheckSquare,
  Users,
  ScrollText,
  Plug,
  BarChart3,
  LogOut,
  ChevronDown,
  Bell,
  FolderKanban,
} from "lucide-react";
import { ProjectFilterProvider } from "@/context/ProjectFilterContext";
import { ProjectSwitcher } from "@/components/ProjectSwitcher";

/* ── Nav items per role ── */
type NavItem = { label: string; icon: React.ElementType; href: string };

const navByRole: Record<string, NavItem[]> = {
  business_user: [
    { label: "My tasks",      icon: ClipboardList,   href: "/dashboard/business-user" },
    { label: "Projects",      icon: FolderKanban,    href: "/projects" },
    { label: "Notifications", icon: Bell,            href: "/notifications" },
  ],
  pm_ba: [
    { label: "Dashboard",     icon: LayoutDashboard, href: "/dashboard/pm-ba" },
    { label: "Projects",      icon: FolderKanban,    href: "/projects" },
    { label: "Checklists",    icon: ClipboardList,   href: "/dashboard/pm-ba/checklists" },
    { label: "Progress",      icon: BarChart3,       href: "/dashboard/pm-ba/progress" },
    { label: "Sign-offs",     icon: CheckSquare,     href: "/dashboard/pm-ba/signoffs" },
    { label: "Notifications", icon: Bell,            href: "/notifications" },
  ],
  business_owner: [
    { label: "Dashboard",     icon: LayoutDashboard, href: "/dashboard/business-owner" },
    { label: "Projects",      icon: FolderKanban,    href: "/projects" },
    { label: "Sign-offs",     icon: CheckSquare,     href: "/dashboard/business-owner/signoffs" },
    { label: "Notifications", icon: Bell,            href: "/notifications" },
  ],
  admin: [
    { label: "Dashboard",         icon: LayoutDashboard, href: "/dashboard/admin" },
    { label: "Projects",          icon: FolderKanban,    href: "/projects" },
    { label: "User Management",   icon: Users,           href: "/dashboard/admin/users" },
    { label: "Audit Log",         icon: ScrollText,      href: "/dashboard/admin/audit-log" },
    { label: "Integrations",      icon: Plug,            href: "/dashboard/admin/integrations" },
  ],
};

const roleLabel: Record<string, string> = {
  business_user:  "Business User",
  pm_ba:          "PM / BA",
  business_owner: "Business Owner",
  admin:          "Admin",
};

const roleBadgeColor: Record<string, string> = {
  business_user:  "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  pm_ba:          "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  business_owner: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  admin:          "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
};

function getInitials(email: string | null | undefined, name: string | null | undefined) {
  if (name) return name.slice(0, 2).toUpperCase();
  if (email) return email.slice(0, 2).toUpperCase();
  return "U";
}

/* ── App Sidebar ── */
function AppSidebar() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const role = profile?.role ?? "business_user";
  const navItems = navByRole[role] ?? [];

  return (
    <Sidebar collapsible="icon" variant="sidebar">
      {/* Brand */}
      <SidebarHeader className="px-4 py-5 border-b border-sidebar-border/30">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-base shadow-md transition-transform hover:scale-105">
            U
          </div>
          <span className="font-bold text-lg tracking-tight truncate group-data-[collapsible=icon]:hidden">
            UATPilot
          </span>
        </div>
      </SidebarHeader>

      {/* Navigation */}
      <SidebarContent className="pt-3 px-2">
        <SidebarGroup>
          <SidebarGroupLabel className="text-xs uppercase tracking-wider text-sidebar-foreground/60 font-semibold mb-2 px-2">
            Navigation
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {navItems.map((item) => {
                const isActive =
                  location.pathname === item.href ||
                  (item.href === "/projects" && location.pathname.startsWith("/projects/"));
                return (
                  <SidebarMenuItem key={item.label}>
                    <SidebarMenuButton
                      isActive={isActive}
                      tooltip={item.label}
                      onClick={() => navigate(item.href)}
                      className="transition-all duration-200 hover:translate-x-0.5 data-[active=true]:bg-primary/10 data-[active=true]:text-primary data-[active=true]:font-semibold"
                    >
                      <item.icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      {/* User footer */}
      <SidebarFooter className="border-t border-sidebar-border/30 p-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex w-full items-center gap-3 rounded-lg p-2.5 text-left hover:bg-sidebar-accent transition-all duration-200 hover:scale-[1.02]">
              <Avatar className="h-8 w-8 shrink-0 ring-2 ring-primary/20">
                <AvatarFallback className="bg-primary text-primary-foreground text-xs font-semibold">
                  {getInitials(profile?.email, profile?.displayName)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0 group-data-[collapsible=icon]:hidden">
                <p className="text-sm font-medium truncate text-sidebar-foreground">
                  {profile?.displayName || profile?.email}
                </p>
                <span className={`inline-block mt-1 px-2 py-0.5 text-[10px] font-semibold rounded-md ${roleBadgeColor[role]}`}>
                  {roleLabel[role]}
                </span>
              </div>
              <ChevronDown className="h-4 w-4 opacity-50 shrink-0 group-data-[collapsible=icon]:hidden transition-transform duration-200" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-56">
            <div className="px-3 py-2.5">
              <p className="text-sm font-semibold truncate">{profile?.displayName || "User"}</p>
              <p className="text-xs text-muted-foreground truncate mt-0.5">{profile?.email}</p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive focus:text-destructive gap-2 cursor-pointer"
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

  const titleMap: Record<string, string> = {
    "/dashboard/business-user":  "Dashboard",
    "/dashboard/pm-ba":          "Dashboard",
    "/dashboard/business-owner": "Dashboard",
    "/dashboard/admin":          "Dashboard",
    "/unauthorized":             "Access Denied",
    "/projects":                 "Projects",
    "/notifications":            "Notifications",
  };

  const title =
    titleMap[location.pathname] ??
    (location.pathname.includes("/review") ? "Checklist Review" :
     location.pathname.includes("/signoff") ? "Sign-off Review" :
     location.pathname.startsWith("/projects/") ? "Project" : "UATPilot");
  const showSwitcher = location.pathname.startsWith("/dashboard/");

  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b bg-background/80 backdrop-blur-sm px-4">
      <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
      <Separator orientation="vertical" className="h-5" />
      <h1 className="text-sm font-semibold text-foreground">{title}</h1>
      {showSwitcher && (
        <div className="ml-auto">
          <ProjectSwitcher />
        </div>
      )}
    </header>
  );
}

/* ── Main Layout ── */
export function DashboardLayout() {
  return (
    <TooltipProvider delayDuration={300}>
      <ProjectFilterProvider>
      <SidebarProvider defaultOpen={true}>
        <div className="flex min-h-screen w-full">
          <AppSidebar />
          <div className="flex flex-1 flex-col min-w-0">
            <TopBar />
            <main className="flex-1 overflow-auto">
              <div className="page-enter">
                <Outlet />
              </div>
            </main>
          </div>
        </div>
      </SidebarProvider>
      </ProjectFilterProvider>
    </TooltipProvider>
  );
}
