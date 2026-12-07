import { Link, Outlet, useLocation } from "react-router-dom";
import { useAuth, displayNameOf } from "@/context/AuthContext";
import { PageTitleProvider, usePageTitleValue } from "@/context/PageTitleContext";
import { CompleteNameDialog } from "@/components/CompleteNameDialog";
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
  SidebarMenuBadge,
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
  Check,
  Mail,
  UserCog,
} from "lucide-react";
import { ProjectFilterProvider, useProjectFilter } from "@/context/ProjectFilterContext";
import { ProjectChip } from "@/components/ui/project-chip";
import { initialsOf } from "@/lib/utils";
import { ChatUnreadProvider, useChatUnread, badgeLabel } from "@/context/ChatUnreadContext";
import { ProjectSwitcher } from "@/components/ProjectSwitcher";
import { getRoleTheme } from "@/lib/roleTheme";

/* ── Nav items per role ── */
// `match` lists path prefixes of detail pages that belong under this item, so it stays highlighted there.
type NavItem = { label: string; icon: React.ElementType; href: string; match?: string[] };

const navByRole: Record<string, NavItem[]> = {
  business_user: [
    { label: "My tasks",      icon: ClipboardList,   href: "/dashboard/business-user" },
    { label: "Projects",      icon: FolderKanban,    href: "/projects", match: ["/projects/"] },
    { label: "Email",         icon: Mail,            href: "/messages" },
    { label: "Notifications", icon: Bell,            href: "/notifications", match: ["/dashboard/business-user/notifications"] },
  ],
  pm_ba: [
    { label: "Dashboard",     icon: LayoutDashboard, href: "/dashboard/pm-ba" },
    { label: "Projects",      icon: FolderKanban,    href: "/projects", match: ["/projects/"] },
    { label: "Checklists",    icon: ClipboardList,   href: "/dashboard/pm-ba/checklists", match: ["/checklist/"] },
    { label: "Progress",      icon: BarChart3,       href: "/dashboard/pm-ba/progress" },
    { label: "Sign-offs",     icon: CheckSquare,     href: "/dashboard/pm-ba/signoffs", match: ["/dashboard/pm-ba/signoff/"] },
    { label: "Email",         icon: Mail,            href: "/messages" },
    { label: "Notifications", icon: Bell,            href: "/notifications" },
  ],
  business_owner: [
    { label: "Dashboard",     icon: LayoutDashboard, href: "/dashboard/business-owner" },
    { label: "Projects",      icon: FolderKanban,    href: "/projects", match: ["/projects/"] },
    { label: "Sign-offs",     icon: CheckSquare,     href: "/dashboard/business-owner/signoffs", match: ["/dashboard/business-owner/signoff/"] },
    { label: "Email",         icon: Mail,            href: "/messages" },
    { label: "Notifications", icon: Bell,            href: "/notifications" },
  ],
  admin: [
    { label: "Dashboard",         icon: LayoutDashboard, href: "/dashboard/admin" },
    { label: "Projects",          icon: FolderKanban,    href: "/projects", match: ["/projects/"] },
    { label: "User management",   icon: Users,           href: "/dashboard/admin/users" },
    { label: "Audit log",         icon: ScrollText,      href: "/dashboard/admin/audit-log" },
    { label: "Integrations",      icon: Plug,            href: "/dashboard/admin/integrations" },
    { label: "Email",         icon: Mail,            href: "/messages" },
    { label: "Notifications",     icon: Bell,            href: "/notifications" },
  ],
};

const roleLabel: Record<string, string> = {
  business_user:  "Business user",
  pm_ba:          "PM / BA",
  business_owner: "Business owner",
  admin:          "Admin",
};

function isNavItemActive(item: NavItem, pathname: string) {
  return pathname === item.href || (item.match ?? []).some((prefix) => pathname.startsWith(prefix));
}

function getNavItems(role: string | null | undefined): NavItem[] {
  return (role && navByRole[role]) || [];
}

function getInitials(email: string | null | undefined, name: string | null | undefined) {
  return initialsOf(name, email?.split("@")[0]);
}

/* ── App Sidebar ── */
function AppSidebar() {
  const { profile, signOut } = useAuth();
  const location = useLocation();
  const role = profile?.role ?? "";
  const theme = getRoleTheme(role);
  const navItems = getNavItems(role);
  const { totalChatUnread, notificationsUnread, unreadByProject } = useChatUnread();
  const { projects } = useProjectFilter();
  // Unread counts shown next to nav items, keyed by destination.
  const badges: Record<string, { count: number; label: string }> = {
    "/projects": { count: totalChatUnread, label: "unread chat messages" },
    "/notifications": { count: notificationsUnread, label: "unread notifications" },
  };

  return (
    <Sidebar collapsible="icon" variant="sidebar">
      {/* Brand */}
      <SidebarHeader className="h-14 justify-center px-4 border-b border-sidebar-border">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <Check className="size-4" strokeWidth={3} aria-hidden />
            </div>
            <span className="font-semibold text-[15px] tracking-tight truncate group-data-[collapsible=icon]:hidden">
              UATPilot
            </span>
          </div>
          {roleLabel[role] && (
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide shrink-0 group-data-[collapsible=icon]:hidden ${theme.badgeClass}`}>
              {roleLabel[role]}
            </span>
          )}
        </div>
      </SidebarHeader>

      {/* Navigation */}
      <SidebarContent className="pt-2 px-2">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {navItems.map((item) => {
                const isActive = isNavItemActive(item, location.pathname);
                const badge = badges[item.href];
                return (
                  <SidebarMenuItem key={item.label}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={item.label}
                      className="h-8 text-sidebar-foreground/80 transition-colors duration-150 hover:text-sidebar-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground data-[active=true]:font-medium [&>svg]:text-sidebar-foreground/50 data-[active=true]:[&>svg]:text-primary"
                    >
                      <Link to={item.href} aria-current={isActive ? "page" : undefined}>
                        <item.icon className="h-4 w-4" />
                        <span>{item.label}</span>
                        {badge && badge.count > 0 && <span className="sr-only">, {badge.count} {badge.label}</span>}
                      </Link>
                    </SidebarMenuButton>
                    {badge && badge.count > 0 && (
                      <SidebarMenuBadge aria-hidden className="tabular bg-primary text-primary-foreground peer-data-active/menu-button:text-primary-foreground peer-hover/menu-button:text-primary-foreground rounded-full">
                        {badgeLabel(badge.count)}
                      </SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {projects.length > 0 && (
          <SidebarGroup className="group-data-[collapsible=icon]:hidden">
            <SidebarGroupLabel className="px-2 text-xs font-medium text-sidebar-foreground/55">
              Your projects
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {projects.slice(0, 8).map((p) => {
                  const href = "/projects/" + p.id;
                  const here = location.pathname === href;
                  const unread = unreadByProject[p.id] ?? 0;
                  return (
                    <SidebarMenuItem key={p.id}>
                      <SidebarMenuButton
                        asChild
                        isActive={here}
                        className="h-8 text-sidebar-foreground/80 hover:text-sidebar-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground data-[active=true]:font-medium"
                      >
                        <Link to={href} aria-current={here ? "page" : undefined}>
                          <ProjectChip id={p.id} className="mx-[3px]" />
                          <span className="truncate">{p.name}</span>
                          {unread > 0 && <span className="sr-only">, {unread} unread messages</span>}
                        </Link>
                      </SidebarMenuButton>
                      {unread > 0 && (
                        <SidebarMenuBadge aria-hidden className="tabular rounded-full bg-primary/10 text-primary">
                          {badgeLabel(unread)}
                        </SidebarMenuBadge>
                      )}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      {/* User footer */}
      <SidebarFooter className="border-t border-sidebar-border p-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left transition-colors duration-150 hover:bg-sidebar-accent">
              <Avatar className="size-8 shrink-0">
                <AvatarFallback className={theme.avatarClass + " text-xs font-semibold"}>
                  {getInitials(profile?.email, profile?.displayName)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0 group-data-[collapsible=icon]:hidden">
                <p className="text-sm font-medium truncate text-sidebar-foreground">
                  {displayNameOf(profile, profile?.email || "Account")}
                </p>
                {roleLabel[role] && <p className="truncate text-xs text-sidebar-foreground/60">{roleLabel[role]}</p>}
              </div>
              <ChevronDown className="h-4 w-4 opacity-50 shrink-0 group-data-[collapsible=icon]:hidden" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-56">
            <div className="px-3 py-2.5">
              <p className="text-sm font-semibold truncate">{displayNameOf(profile, "Account")}</p>
              <p className="text-xs text-muted-foreground truncate mt-0.5">{profile?.email}</p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild className="gap-2 cursor-pointer">
              <Link to="/profile">
                <UserCog className="h-4 w-4" />
                Edit profile
              </Link>
            </DropdownMenuItem>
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
  const { profile } = useAuth();
  const pageTitle = usePageTitleValue();
  const { pathname } = location;

  // The sidebar item this page lives under, so the top bar agrees with what's highlighted.
  const section = getNavItems(profile?.role).find((item) => isNavItemActive(item, pathname));
  // A detail page's own name once it has loaded (set via usePageTitle), else a generic label.
  const pageLabel =
    pageTitle ??
    (pathname.startsWith("/checklist/") ? "Checklist review" :
     pathname.includes("/signoff/") ? "Sign-off review" :
     pathname.startsWith("/projects/") ? "Project" :
     pathname === "/profile" ? "Profile" :
     pathname === "/unauthorized" ? "Access denied" : "UATPilot");
  const isDetail = section !== undefined && pathname !== section.href;
  const showSwitcher = pathname.startsWith("/dashboard/");
  const theme = getRoleTheme(profile?.role);

  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-t-[3px] border-t-primary bg-background/95 backdrop-blur-xs px-4">
      <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
      <Separator orientation="vertical" className="h-5" />
      <nav aria-label="Breadcrumb" className="min-w-0">
        <ol className="flex items-center gap-1.5 text-sm">
          {isDetail ? (
            <>
              <li>
                <Link to={section.href} className="text-muted-foreground hover:text-foreground transition-colors">
                  {section.label}
                </Link>
              </li>
              <li aria-hidden="true" className="text-muted-foreground/60">/</li>
              <li aria-current="page" className="font-semibold text-foreground truncate">{pageLabel}</li>
            </>
          ) : (
            <li aria-current="page" className="font-semibold text-foreground truncate">
              {section?.label ?? pageLabel}
            </li>
          )}
        </ol>
      </nav>
      <div className="ml-auto flex items-center gap-2.5">
        {profile?.role && (
          <span className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${theme.badgeClass}`}>
            <span className={`size-1.5 rounded-full ${theme.dotClass}`} aria-hidden />
            {theme.pillarTitle}
          </span>
        )}
        {showSwitcher && <ProjectSwitcher />}
      </div>
    </header>
  );
}

/* ── Main Layout ── */
export function DashboardLayout() {
  const { profile } = useAuth();
  const roleAttr = profile?.role || undefined;

  return (
    <TooltipProvider delayDuration={300}>
      <ProjectFilterProvider>
      <ChatUnreadProvider>
      <PageTitleProvider>
      <SidebarProvider defaultOpen={true}>
        <div className="flex min-h-screen w-full" data-role={roleAttr}>
          <AppSidebar />
          <div className="flex flex-1 flex-col min-w-0">
            <TopBar />
            <main className="flex-1 overflow-auto">
              <Outlet />
            </main>
            <CompleteNameDialog />
          </div>
        </div>
      </SidebarProvider>
      </PageTitleProvider>
      </ChatUnreadProvider>
      </ProjectFilterProvider>
    </TooltipProvider>
  );
}
