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
  ChevronDown,
  Bell,
} from "lucide-react";

/* ── Nav items per role ── */
type NavItem = { label: string; icon: React.ElementType; href: string };

const navByRole: Record<string, NavItem[]> = {
  business_user: [
    { label: "Dashboard",   icon: LayoutDashboard, href: "/dashboard/business-user" },
    { label: "My Tasks",    icon: ClipboardList,   href: "/dashboard/business-user" },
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
    { label: "Dashboard",         icon: LayoutDashboard, href: "/dashboard/admin" },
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
  business_user:  "bg-emerald-100 text-emerald-700",
  pm_ba:          "bg-blue-100 text-blue-700",
  business_owner: "bg-amber-100 text-amber-700",
  admin:          "bg-rose-100 text-rose-700",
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
      <SidebarHeader className="px-4 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-sm shadow">
            U
          </div>
          <span className="font-bold text-base tracking-tight truncate group-data-[collapsible=icon]:hidden">
            UATPilot
          </span>
        </div>
      </SidebarHeader>

      <Separator className="opacity-20" />

      {/* Navigation */}
      <SidebarContent className="pt-2">
        <SidebarGroup>
          <SidebarGroupLabel className="text-xs uppercase tracking-widest opacity-50 mb-1">
            Navigation
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => {
                const isActive = location.pathname === item.href;
                return (
                  <SidebarMenuItem key={item.label}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={item.label}
                      className="transition-all duration-150"
                    >
                      <button onClick={() => navigate(item.href)} className="w-full">
                        <item.icon className="h-4 w-4" />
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

      {/* User footer */}
      <SidebarFooter className="border-t border-sidebar-border/30 p-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left hover:bg-sidebar-accent transition-colors">
              <Avatar className="h-7 w-7 shrink-0">
                <AvatarFallback className="bg-primary/20 text-primary-foreground text-xs font-semibold">
                  {getInitials(profile?.email, profile?.displayName)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0 group-data-[collapsible=icon]:hidden">
                <p className="text-xs font-medium truncate text-sidebar-foreground">
                  {profile?.displayName || profile?.email}
                </p>
                <span className={`inline-block mt-0.5 px-1.5 py-0 text-[10px] font-semibold rounded-full ${roleBadgeColor[role]}`}>
                  {roleLabel[role]}
                </span>
              </div>
              <ChevronDown className="h-3.5 w-3.5 opacity-50 shrink-0 group-data-[collapsible=icon]:hidden" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-52">
            <div className="px-3 py-2">
              <p className="text-sm font-medium truncate">{profile?.displayName || "User"}</p>
              <p className="text-xs text-muted-foreground truncate">{profile?.email}</p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive focus:text-destructive gap-2"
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
  };

  const title =
    titleMap[location.pathname] ??
    (location.pathname.includes("/review") ? "Checklist Review" :
     location.pathname.includes("/signoff") ? "Sign-off Review" : "UATPilot");

  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b bg-background/80 backdrop-blur-sm px-4">
      <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
      <Separator orientation="vertical" className="h-5" />
      <h1 className="text-sm font-semibold text-foreground">{title}</h1>
    </header>
  );
}

/* ── Main Layout ── */
export function DashboardLayout() {
  return (
    <TooltipProvider delayDuration={300}>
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
    </TooltipProvider>
  );
}
