import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { homeForRole, type Role } from "@/lib/access";
import { ROLE_THEMES, ROLE_ORDER } from "@/lib/roleTheme";
import { TONE_CLASSES, statusInfo } from "@/lib/status";
import { Button } from "@/components/ui/button";
import {
  ArrowRight,
  Bell,
  Bug,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Cpu,
  Database,
  FolderKanban,
  GitBranch,
  Image as ImageIcon,
  LayoutDashboard,
  Lock,
  Mail,
  Maximize2,
  Play,
  Plug,
  RefreshCw,
  ScrollText,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  X,
  XCircle,
  Zap,
} from "lucide-react";

type TaskStatus = "pending" | "in_progress" | "completed" | "blocked";

interface DemoTask {
  id: string;
  ref: string;
  description: string;
  release: string;
  status: TaskStatus;
  hasEvidence: boolean;
}

const INITIAL_DEMO_TASKS: DemoTask[] = [
  {
    id: "t1",
    ref: "AC-1.1",
    description: "Verify password reset email arrives within 60 seconds and link opens staging reset screen",
    release: "Release v2.4",
    status: "completed",
    hasEvidence: true,
  },
  {
    id: "t2",
    ref: "AC-1.2",
    description: "Confirm OTP locks account after 3 invalid attempts and displays plain-English recovery prompt",
    release: "Release v2.4",
    status: "in_progress",
    hasEvidence: false,
  },
  {
    id: "t3",
    ref: "AC-2.4",
    description: "Validate UPI checkout receipt PDF download on mobile Safari without layout clipping",
    release: "Release v2.4",
    status: "blocked",
    hasEvidence: true,
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "BRD Upload",
    owner: "pm_ba" as Role,
    summary: "PM / BA uploads PDF, DOCX, TXT, or Markdown BRDs scoped to a client project & release.",
    detail: "Files are stored securely in Cloudinary or local private storage and scoped strictly to project members.",
    artifact: "Customer Login and Password Reset.pdf",
  },
  {
    step: "02",
    title: "Gemini AI Checklist",
    owner: "pm_ba" as Role,
    summary: "Google Gemini 2.5 Flash translates technical requirements into business-readable validation steps.",
    detail: "Each generated test preserves a direct source acceptance-criteria reference back to the original BRD clause.",
    artifact: "12 plain-English tests · 100% clause traceability",
  },
  {
    step: "03",
    title: "Assignment & Reminders",
    owner: "pm_ba" as Role,
    summary: "PM / BA groups items, assigns Business Users, sets due dates, and automates Brevo reminders.",
    detail: "Editing an assigned item notifies testers in-app immediately and batches email alerts every 5 minutes.",
    artifact: "Brevo automated deadline digests",
  },
  {
    step: "04",
    title: "Staging Execution",
    owner: "business_user" as Role,
    summary: "Business Users run tests in staging, update status, and attach screenshot evidence.",
    detail: "Status transitions follow strict validation (Not started → In progress → Passed / Blocked).",
    artifact: "Screenshot evidence attached per item",
  },
  {
    step: "05",
    title: "Jira uat-origin Sync",
    owner: "business_user" as Role,
    summary: "Reported UAT defects auto-create Jira tickets tagged with uat-origin (BR-003).",
    detail: "Signed Jira webhooks sync resolutions and reopens back to UATPilot within seconds; failed creates retry every 30m.",
    artifact: "POST /api/v1/webhooks/jira · label: uat-origin",
  },
  {
    step: "06",
    title: "BR-001 Sign-Off Gate",
    owner: "pm_ba" as Role,
    summary: "Server-side gate verifies 100% tests passed and 0 open UAT issues before AI summary generation.",
    detail: "Premature sign-offs are blocked automatically; any checklist edit while waiting withdraws the sign-off.",
    artifact: "BR-001 enforced server-side",
  },
  {
    step: "07",
    title: "Human Approval",
    owner: "business_owner" as Role,
    summary: "Business Owner reviews the Gemini AI sign-off summary in a read-only view and approves or rejects.",
    detail: "BR-002 guarantees the system never auto-approves releases; approval locks the checklist permanently.",
    artifact: "BR-002 human decision gate",
  },
  {
    step: "08",
    title: "Immutable Audit Trail",
    owner: "admin" as Role,
    summary: "Every checklist completion, Jira webhook sync, and approval decision is recorded with timestamps.",
    detail: "Admins monitor platform health, manage user roles, and export complete compliance audit logs.",
    artifact: "PostgreSQL timestamped audit log",
  },
];

const PREVIEW_GALLERY = [
  {
    id: "landing",
    title: "Landing Page",
    subtitle: "Dynamic hero & interactive role switcher",
    src: "/previews/landing-page.jpg",
    badge: "Public Entry",
    badgeClass: "bg-blue-50 text-blue-700 ring-1 ring-blue-600/20",
  },
  {
    id: "business_user",
    title: "Business User Window",
    subtitle: "Emerald theme · UAT task execution & issue capture",
    src: "/previews/business-user-ui.jpg",
    badge: "Emerald",
    badgeClass: ROLE_THEMES.business_user.badgeClass,
  },
  {
    id: "pm_ba",
    title: "PM / BA Window",
    subtitle: "Cobalt Blue theme · BRD upload & Gemini checklists",
    src: "/previews/project-manager-ui.jpg",
    badge: "Cobalt Blue",
    badgeClass: ROLE_THEMES.pm_ba.badgeClass,
  },
  {
    id: "business_owner",
    title: "Business Owner Window",
    subtitle: "Royal Violet theme · BR-001 gate & human sign-off",
    src: "/previews/business-owner-ui.jpg",
    badge: "Royal Violet",
    badgeClass: ROLE_THEMES.business_owner.badgeClass,
  },
  {
    id: "admin",
    title: "Admin Window",
    subtitle: "Amber-Bronze theme · Users, integrations & audit log",
    src: "/previews/admin-ui.jpg",
    badge: "Amber-Bronze",
    badgeClass: ROLE_THEMES.admin.badgeClass,
  },
];

export function LandingPage() {
  const { firebaseUser, profile } = useAuth();
  const dashboardHome = homeForRole(profile?.role);

  const [activeRole, setActiveRole] = useState<Role>("pm_ba");
  const [openDropdown, setOpenDropdown] = useState<"workflow" | "roles" | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeWorkflowIdx, setActiveWorkflowIdx] = useState(1);

  // Interactive Business User demo state
  const [demoTasks, setDemoTasks] = useState<DemoTask[]>(INITIAL_DEMO_TASKS);
  const [issuePreviewOpen, setIssuePreviewOpen] = useState(false);

  // Interactive PM/BA demo state
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiGenerated, setAiGenerated] = useState(true);

  // Interactive Business Owner demo state
  const [ownerDecision, setOwnerDecision] = useState<"ready" | "approved" | "rejected">("ready");

  // Interactive Admin demo state
  const [adminTab, setAdminTab] = useState<"health" | "users" | "audit">("health");

  // Interactive BR-001 Rule Simulator
  const [allTestsPassed, setAllTestsPassed] = useState(true);
  const [allIssuesResolved, setAllIssuesResolved] = useState(false);

  // Lightbox for preview images
  const [lightboxItem, setLightboxItem] = useState<(typeof PREVIEW_GALLERY)[number] | null>(null);

  const theme = ROLE_THEMES[activeRole];
  const br001Ready = allTestsPassed && allIssuesResolved;

  useEffect(() => {
    const closeMenus = () => setOpenDropdown(null);
    if (openDropdown) {
      window.addEventListener("click", closeMenus);
      return () => window.removeEventListener("click", closeMenus);
    }
  }, [openDropdown]);

  const scrollToSection = (id: string) => {
    setOpenDropdown(null);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  const selectRoleAndScroll = (role: Role) => {
    setActiveRole(role);
    setOpenDropdown(null);
    document.getElementById("showcase")?.scrollIntoView({ behavior: "smooth" });
  };

  const handleTriggerAiChecklist = () => {
    setAiGenerating(true);
    setTimeout(() => {
      setAiGenerating(false);
      setAiGenerated(true);
    }, 650);
  };

  const cycleTaskStatus = (taskId: string) => {
    const order: TaskStatus[] = ["pending", "in_progress", "completed", "blocked"];
    setDemoTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const next = order[(order.indexOf(t.status) + 1) % order.length];
        return { ...t, status: next };
      })
    );
  };

  const searchableItems = [
    ...ROLE_ORDER.map((r) => ({
      label: `${ROLE_THEMES[r].label} Window — ${ROLE_THEMES[r].pillarTitle}`,
      action: () => selectRoleAndScroll(r),
      dot: ROLE_THEMES[r].dotClass,
    })),
    {
      label: "BR-001 Sign-Off Gate Simulator",
      action: () => scrollToSection("rules"),
      dot: "bg-violet-500",
    },
    {
      label: "8-Step BRD to Sign-Off Workflow",
      action: () => scrollToSection("workflow"),
      dot: "bg-blue-500",
    },
    {
      label: "5 UI Interface Mockup Gallery",
      action: () => scrollToSection("gallery"),
      dot: "bg-emerald-500",
    },
  ].filter((item) => item.label.toLowerCase().includes(searchQuery.toLowerCase()));

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 selection:bg-blue-600/20">
      {/* ── Hero + Diagonal Gradient Ribbons (Mivada-inspired structure in UATPilot palette) ── */}
      <section className="relative overflow-hidden pb-36 pt-5 sm:pb-44">
        {/* Base deep cobalt-indigo backdrop */}
        <div
          className="absolute inset-0 transition-colors duration-700"
          style={{
            background: `linear-gradient(135deg, #0F172A 0%, #1E3A8A 38%, ${theme.hex} 78%, #4F46E5 100%)`,
          }}
          aria-hidden
        />

        {/* Sweeping diagonal layered ribbons */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
          <div
            className="absolute -left-24 -top-20 h-[140%] w-[36%] -skew-x-18 opacity-45 transition-all duration-700"
            style={{
              background: "linear-gradient(180deg, rgba(59,130,246,0.55) 0%, rgba(30,58,138,0.12) 100%)",
            }}
          />
          <div
            className="absolute left-[22%] -top-24 h-[145%] w-[28%] -skew-x-18 opacity-35 transition-all duration-700"
            style={{
              background: `linear-gradient(180deg, ${theme.hex}88 0%, rgba(99,102,241,0.15) 100%)`,
            }}
          />
          <div
            className="absolute left-[48%] -top-16 h-[140%] w-[26%] -skew-x-18 opacity-40 transition-all duration-700"
            style={{
              background: "linear-gradient(180deg, rgba(124,58,237,0.55) 0%, rgba(37,99,235,0.1) 100%)",
            }}
          />
          <div
            className="absolute -right-16 -top-24 h-[145%] w-[30%] -skew-x-18 opacity-50 transition-all duration-700"
            style={{
              background: `linear-gradient(180deg, ${theme.hex}cc 0%, rgba(15,23,42,0.2) 100%)`,
            }}
          />
          {/* Subtle top/bottom vignette for legibility */}
          <div className="absolute inset-0 bg-gradient-to-b from-slate-950/20 via-transparent to-slate-950/30" />
        </div>

        {/* ── Floating Frosted Pill Navbar ── */}
        <header className="relative z-40 mx-auto max-w-6xl px-4 sm:px-6">
          <nav
            aria-label="Primary"
            className="flex items-center justify-between rounded-full border border-white/70 bg-white/92 px-4 py-2 shadow-[0_14px_40px_-12px_rgba(15,23,42,0.35)] backdrop-blur-md sm:px-6"
          >
            {/* Brand */}
            <Link to="/" className="flex items-center gap-2.5 shrink-0">
              <span
                className="flex size-8 items-center justify-center rounded-xl text-white shadow-xs transition-colors duration-500"
                style={{ backgroundColor: theme.hex }}
              >
                <Check className="size-4" strokeWidth={3} aria-hidden />
              </span>
              <span className="text-[16px] font-bold tracking-tight text-slate-900">
                UATPilot
              </span>
            </Link>

            {/* Center Links + Dropdowns */}
            <div className="hidden md:flex items-center gap-1">
              {/* Workflow dropdown */}
              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => setOpenDropdown(openDropdown === "workflow" ? null : "workflow")}
                  className="inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 cursor-pointer"
                >
                  Workflow <ChevronDown className="size-3.5 opacity-60" />
                </button>
                {openDropdown === "workflow" && (
                  <div className="absolute left-0 top-full mt-3 w-80 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                    <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      End-to-End UAT Pipeline
                    </p>
                    {WORKFLOW_STEPS.slice(0, 4).map((w, idx) => (
                      <button
                        key={w.step}
                        type="button"
                        onClick={() => {
                          setActiveWorkflowIdx(idx);
                          scrollToSection("workflow");
                        }}
                        className="flex w-full items-start gap-3 rounded-xl p-2.5 text-left transition-colors hover:bg-slate-50 cursor-pointer"
                      >
                        <span className={`mt-1.5 size-2 shrink-0 rounded-full ${ROLE_THEMES[w.owner].dotClass}`} />
                        <div>
                          <div className="text-xs font-semibold text-slate-900">
                            {w.step}. {w.title}
                          </div>
                          <div className="text-xs text-slate-500 line-clamp-1">{w.summary}</div>
                        </div>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => scrollToSection("workflow")}
                      className="mt-1 flex w-full items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50 cursor-pointer"
                    >
                      Explore all 8 steps <ArrowRight className="size-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Role Windows dropdown */}
              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => setOpenDropdown(openDropdown === "roles" ? null : "roles")}
                  className="inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 cursor-pointer"
                >
                  Role Windows <ChevronDown className="size-3.5 opacity-60" />
                </button>
                {openDropdown === "roles" && (
                  <div className="absolute left-0 top-full mt-3 w-80 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                    <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Four Interrelated Color Workspaces
                    </p>
                    {ROLE_ORDER.map((r) => {
                      const rt = ROLE_THEMES[r];
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => selectRoleAndScroll(r)}
                          className="flex w-full items-start gap-3 rounded-xl p-2.5 text-left transition-colors hover:bg-slate-50 cursor-pointer"
                        >
                          <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${rt.dotClass}`} />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900">{rt.label}</div>
                            <div className="text-xs text-slate-500 truncate">{rt.pillarTitle}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => scrollToSection("rules")}
                className="rounded-full px-3.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 cursor-pointer"
              >
                Business Rules
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("gallery")}
                className="rounded-full px-3.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 cursor-pointer"
              >
                UI Previews
              </button>
            </div>

            {/* Right actions */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="Quick jump search"
                className="flex size-8 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 cursor-pointer"
              >
                {searchOpen ? <X className="size-4" /> : <Search className="size-4" />}
              </button>

              {firebaseUser && dashboardHome ? (
                <Button asChild size="sm" className="rounded-full px-4" style={{ backgroundColor: theme.hex }}>
                  <Link to={dashboardHome}>
                    Open Workspace <ArrowRight className="ml-1 size-3.5" />
                  </Link>
                </Button>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="hidden sm:inline-flex rounded-full px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/signup"
                    className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold text-white shadow-sm transition-transform hover:scale-[1.02]"
                    style={{ backgroundColor: theme.hex }}
                  >
                    Get started
                  </Link>
                </>
              )}
            </div>
          </nav>

          {/* Optional quick-jump search bar */}
          {searchOpen && (
            <div className="mx-auto mt-2.5 max-w-xl rounded-2xl border border-white/70 bg-white/95 p-3 shadow-xl backdrop-blur-md">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                <Search className="size-4 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Jump to a role window, BR-001 gate, or mockup preview..."
                  className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                />
              </div>
              <div className="mt-2 grid gap-1">
                {searchableItems.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      item.action();
                      setSearchOpen(false);
                      setSearchQuery("");
                    }}
                    className="flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <span className={`size-2 rounded-full ${item.dot}`} />
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </header>

        {/* ── Editorial Split Hero Copy (Mivada-style left headline + right narrative) ── */}
        <div className="relative z-10 mx-auto mt-12 max-w-6xl px-4 sm:mt-16 sm:px-6">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1 text-xs font-medium text-white backdrop-blur-xs">
                <Sparkles className="size-3.5 text-sky-200" />
                Powered by Google Gemini 2.5 Flash · Jira uat-origin Sync
              </div>
              <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]">
                Where business clarity turns into release sign-off
              </h1>
            </div>

            <div className="lg:col-span-5 lg:pb-1">
              <p className="text-base leading-relaxed text-white/90 sm:text-[17px]">
                At UATPilot, we transform technical BRDs into plain-English UAT checklists, automate stakeholder reminders via Brevo, isolate business bugs in Jira under <code className="rounded bg-white/15 px-1.5 py-0.5 text-xs font-semibold text-white">uat-origin</code>, and enforce auditable human sign-offs.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Button
                  size="lg"
                  onClick={() => scrollToSection("showcase")}
                  className="rounded-full bg-white text-slate-900 hover:bg-slate-100 shadow-md px-5 font-semibold cursor-pointer"
                >
                  Explore role windows <ArrowRight className="ml-1.5 size-4" />
                </Button>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-sm font-medium text-white backdrop-blur-xs hover:bg-white/20 transition-colors"
                >
                  Sign in to app
                </Link>
              </div>
            </div>
          </div>

          {/* ── Centered Dark Pill Role Switcher (Inspired by Mivada black pill bar) ── */}
          <div className="mt-12 flex flex-col items-center">
            <div
              role="tablist"
              aria-label="Switch UATPilot role window preview"
              className="inline-flex flex-wrap items-center justify-center gap-1 rounded-full border border-white/15 bg-[#12131A]/95 p-1.5 shadow-2xl backdrop-blur-md"
            >
              {ROLE_ORDER.map((r) => {
                const rt = ROLE_THEMES[r];
                const isActive = activeRole === r;
                return (
                  <button
                    key={r}
                    role="tab"
                    aria-selected={isActive}
                    type="button"
                    onClick={() => setActiveRole(r)}
                    className={`relative inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold tracking-wider transition-all duration-300 cursor-pointer sm:px-5 ${
                      isActive
                        ? "text-white shadow-lg"
                        : "text-slate-300 hover:text-white hover:bg-white/5"
                    }`}
                    style={
                      isActive
                        ? {
                            backgroundColor: rt.hex,
                            boxShadow: `0 6px 20px -4px ${rt.hex}aa`,
                          }
                        : undefined
                    }
                  >
                    <span
                      className={`size-2 rounded-full transition-transform ${isActive ? "bg-white scale-110" : ""}`}
                      style={!isActive ? { backgroundColor: rt.hex } : undefined}
                      aria-hidden
                    />
                    {rt.shortLabel}
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-center text-xs font-medium text-white/80">
              Active window: <span className="font-semibold text-white">{theme.label}</span> — {theme.tagline}
            </p>
          </div>
        </div>
      </section>

      {/* ── Overlapping Live Interactive Role Window Showcase ── */}
      <section id="showcase" className="relative z-20 mx-auto -mt-28 max-w-6xl px-4 sm:-mt-32 sm:px-6">
        <div
          data-role={activeRole}
          className="overflow-hidden rounded-3xl border border-slate-200/90 bg-background shadow-[0_30px_80px_-20px_rgba(15,23,42,0.28)] transition-all duration-300"
        >
          {/* Browser / App Window Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-t-[4px] border-t-primary bg-card px-5 py-3">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5" aria-hidden>
                <span className="size-2.5 rounded-full bg-slate-200" />
                <span className="size-2.5 rounded-full bg-slate-200" />
                <span className="size-2.5 rounded-full bg-slate-200" />
              </div>
              <span className="text-xs font-medium text-muted-foreground">
                uatpilot.app{theme.dashboardRoute}
              </span>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${theme.badgeClass}`}>
                <span className={`size-1.5 rounded-full ${theme.dotClass}`} />
                {theme.label} · {theme.pillarTitle}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="hidden sm:inline">Click items inside this live window to test interactions</span>
              <Button asChild size="xs" className="rounded-full">
                <Link to="/signup">
                  Launch {theme.label} <ArrowRight className="ml-1 size-3" />
                </Link>
              </Button>
            </div>
          </div>

          {/* Interactive Role Window Shell (Mirrors Real DashboardLayout) */}
          <div className="grid min-h-[460px] lg:grid-cols-[235px_1fr]">
            {/* Role-Themed Sidebar */}
            <aside className="hidden border-r border-sidebar-border bg-sidebar p-3 lg:flex lg:flex-col lg:justify-between">
              <div>
                <div className="mb-4 flex items-center justify-between px-2 py-1">
                  <div className="flex items-center gap-2">
                    <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
                      <Check className="size-4" strokeWidth={3} />
                    </span>
                    <span className="font-semibold text-sm text-foreground">UATPilot</span>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${theme.badgeClass}`}>
                    {theme.label}
                  </span>
                </div>

                <div className="space-y-0.5 text-xs font-medium">
                  {activeRole === "business_user" && (
                    <>
                      <SidebarPreviewItem icon={ClipboardList} label="My tasks" active badge="3" />
                      <SidebarPreviewItem icon={FolderKanban} label="Projects" />
                      <SidebarPreviewItem icon={Mail} label="Email" />
                      <SidebarPreviewItem icon={Bell} label="Notifications" badge="2" />
                    </>
                  )}
                  {activeRole === "pm_ba" && (
                    <>
                      <SidebarPreviewItem icon={LayoutDashboard} label="Dashboard" active />
                      <SidebarPreviewItem icon={FolderKanban} label="Projects" />
                      <SidebarPreviewItem icon={ClipboardList} label="Checklists" />
                      <SidebarPreviewItem icon={Zap} label="Progress" />
                      <SidebarPreviewItem icon={CheckCircle2} label="Sign-offs" />
                    </>
                  )}
                  {activeRole === "business_owner" && (
                    <>
                      <SidebarPreviewItem icon={LayoutDashboard} label="Dashboard" active />
                      <SidebarPreviewItem icon={FolderKanban} label="Projects" />
                      <SidebarPreviewItem icon={CheckCircle2} label="Sign-offs" badge="1" />
                      <SidebarPreviewItem icon={Mail} label="Email" />
                    </>
                  )}
                  {activeRole === "admin" && (
                    <>
                      <SidebarPreviewItem icon={LayoutDashboard} label="Dashboard" active />
                      <SidebarPreviewItem icon={FolderKanban} label="Projects" />
                      <SidebarPreviewItem icon={Users} label="User management" />
                      <SidebarPreviewItem icon={ScrollText} label="Audit log" />
                      <SidebarPreviewItem icon={Plug} label="Integrations" />
                    </>
                  )}
                </div>

                <div className="mt-6 px-2">
                  <div className="mb-2 text-[11px] font-medium text-muted-foreground">Your projects</div>
                  <div className="space-y-1.5 text-xs text-foreground/80">
                    <div className="flex items-center gap-2">
                      <span className="size-2 rounded-xs bg-orange-500" />
                      <span>Acme Mobile Banking</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="size-2 rounded-xs bg-teal-500" />
                      <span>Customer Portal</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-sidebar-border bg-card p-2">
                <span className={`flex size-8 items-center justify-center rounded-full text-xs font-semibold ${theme.avatarClass}`}>
                  {activeRole === "business_user"
                    ? "PN"
                    : activeRole === "pm_ba"
                    ? "RM"
                    : activeRole === "business_owner"
                    ? "AK"
                    : "VR"}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-foreground">
                    {activeRole === "business_user"
                      ? "Priya Nair"
                      : activeRole === "pm_ba"
                      ? "Rohan Mehta"
                      : activeRole === "business_owner"
                      ? "Ananya Kapoor"
                      : "Vikram Rao"}
                  </div>
                  <div className="truncate text-[11px] text-muted-foreground">{theme.label}</div>
                </div>
              </div>
            </aside>

            {/* Role Main Workspace Content */}
            <div className="p-5 sm:p-7 space-y-5 bg-background">
              {/* Role Page Header */}
              <div className="flex flex-col gap-3 border-l-[3px] border-l-primary pl-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Good morning</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${theme.badgeClass}`}>
                      <span className={`size-1.5 rounded-full ${theme.dotClass}`} />
                      {theme.label}
                    </span>
                  </div>
                  <h2 className="mt-0.5 text-xl font-semibold tracking-tight text-foreground">
                    {activeRole === "business_user"
                      ? "Priya Nair — Assigned UAT Tasks"
                      : activeRole === "pm_ba"
                      ? "Rohan Mehta — BRDs & Checklists"
                      : activeRole === "business_owner"
                      ? "Ananya Kapoor — Release Readiness"
                      : "Vikram Rao — System Control"}
                  </h2>
                </div>
                <p className="max-w-xs text-xs text-muted-foreground">{theme.description}</p>
              </div>

              {/* ── BUSINESS USER INTERACTIVE WORKSPACE (Emerald) ── */}
              {activeRole === "business_user" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <MiniStat label="Assigned to me" value={demoTasks.length} accent />
                    <MiniStat label="Passed" value={demoTasks.filter((t) => t.status === "completed").length} />
                    <MiniStat label="In progress" value={demoTasks.filter((t) => t.status === "in_progress").length} />
                    <MiniStat label="Blocked" value={demoTasks.filter((t) => t.status === "blocked").length} />
                  </div>

                  <div className="rounded-xl border bg-card shadow-xs overflow-hidden">
                    <div className="flex items-center justify-between border-b bg-muted/30 px-4 py-2.5">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <span className="size-2 rounded-xs bg-orange-500" />
                        Acme Mobile Banking · Release v2.4
                      </div>
                      <span className="text-[11px] text-muted-foreground">
                        Click a status pill to cycle test progress
                      </span>
                    </div>
                    <div className="divide-y">
                      {demoTasks.map((task) => {
                        const info = statusInfo(task.status);
                        const tone = TONE_CLASSES[info.tone];
                        return (
                          <div key={task.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-accent-foreground">
                                  {task.ref}
                                </span>
                                {task.hasEvidence && (
                                  <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                    <ImageIcon className="size-3 text-primary" /> Screenshot attached
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-medium text-foreground">{task.description}</p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <button
                                type="button"
                                onClick={() => cycleTaskStatus(task.id)}
                                className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-medium ring-1 ring-inset transition-transform hover:scale-105 cursor-pointer ${tone.pill}`}
                              >
                                <span className={`size-1.5 rounded-full ${tone.dot}`} />
                                {info.label}
                              </button>
                              <Button
                                size="xs"
                                variant="destructive"
                                onClick={() => setIssuePreviewOpen((v) => !v)}
                                className="cursor-pointer"
                              >
                                <Bug className="mr-1 size-3" /> Report issue
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {issuePreviewOpen && (
                    <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3 text-xs text-rose-900">
                      <div>
                        <span className="font-semibold">Jira UAT Issue Sync Preview (BR-003):</span> Creates{" "}
                        <code className="rounded bg-white px-1.5 py-0.5 font-semibold">UAT-19</code> tagged with{" "}
                        <code className="rounded bg-white px-1.5 py-0.5 font-semibold">uat-origin</code> — kept separate from QA defects.
                      </div>
                      <button
                        type="button"
                        onClick={() => setIssuePreviewOpen(false)}
                        className="ml-3 rounded p-1 hover:bg-rose-100 cursor-pointer"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* ── PM / BA INTERACTIVE WORKSPACE (Cobalt Blue) ── */}
              {activeRole === "pm_ba" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <MiniStat label="Total BRDs" value={8} accent />
                    <MiniStat label="Ready for checklist" value={aiGenerated ? 1 : 2} />
                    <MiniStat label="Processed" value={aiGenerated ? 7 : 6} />
                    <MiniStat label="Failed" value={0} />
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs font-semibold">
                          <Upload className="size-3.5 text-primary" />
                          BRD Ingestion · Gemini 2.5 Flash
                        </div>
                        <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold text-accent-foreground">
                          PDF · DOCX · MD
                        </span>
                      </div>
                      <div className="rounded-lg border border-dashed border-primary/30 bg-accent/40 p-3">
                        <div className="text-xs font-semibold text-foreground">
                          Customer Login and Password Reset.pdf
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          Project: Acme Mobile Banking · Release v2.4
                        </div>
                      </div>
                      <Button
                        size="sm"
                        onClick={handleTriggerAiChecklist}
                        disabled={aiGenerating}
                        className="w-full cursor-pointer"
                      >
                        {aiGenerating ? (
                          <>
                            <RefreshCw className="mr-1.5 size-3.5 animate-spin" />
                            Gemini analyzing BRD clauses…
                          </>
                        ) : (
                          <>
                            <Sparkles className="mr-1.5 size-3.5" />
                            Re-run Gemini AI Checklist Extraction
                          </>
                        )}
                      </Button>
                    </div>

                    <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-foreground">
                          Generated Business-Readable Checklist
                        </span>
                        <span className="text-[11px] font-semibold text-primary">78% complete</span>
                      </div>
                      <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className="bg-emerald-500 w-[62%]" />
                        <div className="bg-blue-500 w-[16%]" />
                        <div className="bg-amber-400 w-[10%]" />
                      </div>
                      <ul className="space-y-2 text-xs">
                        <li className="flex items-start justify-between gap-2 rounded-lg bg-muted/40 p-2">
                          <span>
                            <strong className="text-primary">AC-2.1:</strong> Reset link expires after 15 mins and invalidates prior sessions.
                          </span>
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                            Passed
                          </span>
                        </li>
                        <li className="flex items-start justify-between gap-2 rounded-lg bg-muted/40 p-2">
                          <span>
                            <strong className="text-primary">AC-2.3:</strong> Lockout alert uses plain business copy with support link.
                          </span>
                          <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700">
                            In progress
                          </span>
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* ── BUSINESS OWNER INTERACTIVE WORKSPACE (Royal Violet) ── */}
              {activeRole === "business_owner" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <MiniStat label="Active releases" value={4} />
                    <MiniStat label="Avg. completion" value="100%" accent />
                    <MiniStat label="Pending approvals" value={ownerDecision === "ready" ? 1 : 0} accent />
                    <MiniStat label="Open Jira UAT issues" value={0} />
                  </div>

                  <div className="rounded-xl border-2 border-primary/30 bg-card p-4 shadow-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                          BR-001 Verified · BR-002 Human Approval Gate
                        </span>
                        <h3 className="text-sm font-semibold text-foreground">
                          Release v2.4 — Customer Login & Password Reset
                        </h3>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                          ownerDecision === "approved"
                            ? TONE_CLASSES.success.pill
                            : ownerDecision === "rejected"
                            ? TONE_CLASSES.danger.pill
                            : TONE_CLASSES.signoff.pill
                        }`}
                      >
                        {ownerDecision === "approved"
                          ? "Approved · Checklist Locked"
                          : ownerDecision === "rejected"
                          ? "Rejected · Returned to PM/BA"
                          : "Awaiting sign-off"}
                      </span>
                    </div>

                    <div className="rounded-lg bg-accent/60 p-3 text-xs text-foreground/90 leading-relaxed">
                      <strong className="text-primary">Gemini AI Sign-Off Summary:</strong> All 24 assigned UAT items passed with attached staging evidence. Both Jira <code className="rounded bg-white px-1 py-0.5 text-[11px]">uat-origin</code> issues (UAT-14, UAT-15) were resolved and retested. Ready for final business decision.
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                        <Lock className="size-3.5 text-primary" />
                        System never auto-approves releases
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setOwnerDecision(ownerDecision === "rejected" ? "ready" : "rejected")}
                          className="cursor-pointer"
                        >
                          <XCircle className="mr-1.5 size-3.5 text-rose-600" />
                          {ownerDecision === "rejected" ? "Reset" : "Reject with reason"}
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => setOwnerDecision(ownerDecision === "approved" ? "ready" : "approved")}
                          className="cursor-pointer"
                        >
                          <CheckCircle2 className="mr-1.5 size-3.5" />
                          {ownerDecision === "approved" ? "Approved (Reset demo)" : "Approve Release"}
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ── ADMIN INTERACTIVE WORKSPACE (Amber-Bronze) ── */}
              {activeRole === "admin" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <MiniStat label="Total users" value={42} accent />
                    <MiniStat label="Active checklists" value={12} />
                    <MiniStat label="System health" value="OK" />
                    <MiniStat label="Audit events" value="1,284" />
                  </div>

                  <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            { id: "health", label: "Integrations" },
                            { id: "users", label: "Users & Roles" },
                            { id: "audit", label: "Audit Log" },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setAdminTab(tab.id)}
                            className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                              adminTab === tab.id
                                ? "bg-primary text-primary-foreground"
                                : "text-muted-foreground hover:bg-muted"
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                      <span className="text-[11px] text-muted-foreground">Admin Control Plane</span>
                    </div>

                    {adminTab === "health" && (
                      <div className="grid gap-2 sm:grid-cols-3 text-xs">
                        {[
                          { name: "Firebase Auth", state: "Operational" },
                          { name: "PostgreSQL 15", state: "Operational" },
                          { name: "Redis 7 Cache", state: "Operational" },
                          { name: "Gemini 2.5 Flash", state: "Connected" },
                          { name: "Jira Webhook", state: "Signed HMAC" },
                          { name: "Brevo Email", state: "Operational" },
                        ].map((svc) => (
                          <div key={svc.name} className="flex items-center justify-between rounded-lg border px-3 py-2">
                            <span className="font-medium text-foreground">{svc.name}</span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                              <span className="size-1.5 rounded-full bg-emerald-500" />
                              {svc.state}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {adminTab === "users" && (
                      <div className="grid gap-2 sm:grid-cols-2 text-xs">
                        {ROLE_ORDER.map((r) => (
                          <div key={r} className="flex items-center justify-between rounded-lg border px-3 py-2">
                            <span className="font-medium text-foreground">{ROLE_THEMES[r].pillarTitle}</span>
                            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${ROLE_THEMES[r].badgeClass}`}>
                              {ROLE_THEMES[r].label}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {adminTab === "audit" && (
                      <div className="space-y-1.5 text-xs">
                        {[
                          "10:18 · Ananya Kapoor (Business owner) approved Sign-off v2.4 · checklist locked",
                          "10:12 · Jira Webhook resolved UAT-15 (uat-origin) · BR-001 gate unblocked",
                          "09:44 · Rohan Mehta (PM / BA) generated checklist via Gemini 2.5 Flash",
                        ].map((entry) => (
                          <div key={entry} className="rounded-lg bg-muted/50 px-3 py-2 font-mono text-[11px] text-foreground/85">
                            {entry}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── Interrelated 4-Role Windows Overview ── */}
      <section id="roles" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
              One Family · Four Distinct Role Colors
            </span>
            <h2 className="mt-1.5 text-3xl font-semibold tracking-tight text-slate-900">
              Four color-coded windows, built on one shared grammar
            </h2>
          </div>
          <p className="max-w-md text-sm text-slate-600">
            Every role gets its own signature color for instant situational awareness while sharing the same neutral workspace, Geist typography, and unified status badges.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {ROLE_ORDER.map((r) => {
            const rt = ROLE_THEMES[r];
            const isSelected = activeRole === r;
            return (
              <div
                key={r}
                className={`group flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                  isSelected ? "ring-2" : "border-slate-200"
                }`}
                style={{
                  borderTopWidth: "4px",
                  borderTopColor: rt.hex,
                  ...(isSelected ? { borderColor: rt.hex, boxShadow: `0 12px 30px -12px ${rt.hex}44` } : {}),
                }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${rt.badgeClass}`}>
                      <span className={`size-1.5 rounded-full ${rt.dotClass}`} />
                      {rt.label}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">{rt.hex}</span>
                  </div>
                  <h3 className="mt-3 text-base font-semibold text-slate-900">{rt.pillarTitle}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{rt.description}</p>
                  <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-3">
                    {rt.responsibilities.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-xs text-slate-700">
                        <Check className="mt-0.5 size-3.5 shrink-0" style={{ color: rt.hex }} />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => selectRoleAndScroll(r)}
                  className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer"
                >
                  <Play className="size-3" style={{ color: rt.hex }} />
                  Preview {rt.label} window
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Interactive 8-Step Workflow Pipeline ── */}
      <section id="workflow" className="border-y border-slate-200 bg-white py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
              Strict BRD-to-Approval Traceability
            </span>
            <h2 className="mt-1.5 text-3xl font-semibold tracking-tight text-slate-900">
              Follow how a single BRD moves across all four roles
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Select any stage in the UATPilot lifecycle to inspect who owns it, what happens automatically, and what stays strictly human-controlled.
            </p>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-12">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:col-span-7 lg:grid-cols-2">
              {WORKFLOW_STEPS.map((w, idx) => {
                const ownerTheme = ROLE_THEMES[w.owner];
                const selected = activeWorkflowIdx === idx;
                return (
                  <button
                    key={w.step}
                    type="button"
                    onClick={() => setActiveWorkflowIdx(idx)}
                    className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                      selected
                        ? "bg-slate-900 text-white border-slate-900 shadow-md"
                        : "bg-slate-50/70 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className={`text-xs font-mono font-semibold ${selected ? "text-slate-300" : "text-slate-400"}`}>
                        {w.step}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${ownerTheme.badgeClass}`}>
                        {ownerTheme.label}
                      </span>
                    </div>
                    <div className={`mt-2 text-sm font-semibold ${selected ? "text-white" : "text-slate-900"}`}>
                      {w.title}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active workflow step detail card */}
            {(() => {
              const current = WORKFLOW_STEPS[activeWorkflowIdx];
              const ownerTheme = ROLE_THEMES[current.owner];
              return (
                <div
                  className="lg:col-span-5 flex flex-col justify-between rounded-3xl border p-7 shadow-sm"
                  style={{
                    background: `linear-gradient(155deg, ${ownerTheme.softHex} 0%, #FFFFFF 65%)`,
                    borderColor: `${ownerTheme.hex}33`,
                  }}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono font-semibold uppercase tracking-wider text-slate-500">
                        Stage {current.step} of 08
                      </span>
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${ownerTheme.badgeClass}`}>
                        <span className={`size-1.5 rounded-full ${ownerTheme.dotClass}`} />
                        Owned by {ownerTheme.label}
                      </span>
                    </div>
                    <h3 className="mt-4 text-2xl font-semibold text-slate-900">{current.title}</h3>
                    <p className="mt-3 text-sm leading-relaxed text-slate-700">{current.summary}</p>
                    <p className="mt-3 text-sm leading-relaxed text-slate-600">{current.detail}</p>
                  </div>

                  <div className="mt-6 rounded-2xl border border-slate-200/80 bg-white p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Traceable Output
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs font-semibold text-slate-900">
                      <GitBranch className="size-4" style={{ color: ownerTheme.hex }} />
                      {current.artifact}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </section>

      {/* ── Interactive Business Rules Simulator (BR-001, BR-002, BR-003) ── */}
      <section id="rules" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5 space-y-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-violet-600">
              Enforced Server-Side Governance
            </span>
            <h2 className="text-3xl font-semibold tracking-tight text-slate-900">
              Test the BR-001 Sign-Off Gate live
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              UATPilot enforces three core business rules on the backend so releases never ship with unverified requirements or open UAT defects.
            </p>
            <div className="space-y-3 pt-2">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                <strong className="text-slate-900">BR-001 · Sign-Off Gate:</strong> Blocks summary generation unless 100% of checklist items are passed and 0 UAT Jira issues remain open.
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                <strong className="text-slate-900">BR-002 · Human Approval:</strong> Only a Business Owner can approve or reject a release; AI drafts summaries but never auto-approves.
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                <strong className="text-slate-900">BR-003 · Jira Separation:</strong> Business-reported defects receive the <code className="rounded bg-slate-100 px-1 py-0.5 font-semibold">uat-origin</code> label apart from QA bugs.
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-md sm:p-8 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Interactive Gate Simulator
                  </div>
                  <div className="text-lg font-semibold text-slate-900">
                    Release v2.4 Readiness Check
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                    br001Ready ? TONE_CLASSES.success.pill : TONE_CLASSES.danger.pill
                  }`}
                >
                  <span className={`size-1.5 rounded-full ${br001Ready ? "bg-emerald-500" : "bg-rose-500"}`} />
                  {br001Ready ? "BR-001 Gate Open" : "BR-001 Gate Blocked"}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setAllTestsPassed((v) => !v)}
                  className={`flex items-center justify-between rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                    allTestsPassed ? "border-emerald-300 bg-emerald-50/70" : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900">Checklist Items</div>
                    <div className="mt-0.5 text-xs text-slate-600">
                      {allTestsPassed ? "24 / 24 Passed" : "22 / 24 Passed (2 pending)"}
                    </div>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${allTestsPassed ? "bg-emerald-600 text-white" : "bg-slate-300 text-slate-800"}`}>
                    {allTestsPassed ? "Complete" : "Incomplete"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setAllIssuesResolved((v) => !v)}
                  className={`flex items-center justify-between rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                    allIssuesResolved ? "border-emerald-300 bg-emerald-50/70" : "border-rose-300 bg-rose-50/70"
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900">Jira uat-origin Issues</div>
                    <div className="mt-0.5 text-xs text-slate-600">
                      {allIssuesResolved ? "0 Open Issues" : "1 Open Issue (UAT-19)"}
                    </div>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${allIssuesResolved ? "bg-emerald-600 text-white" : "bg-rose-600 text-white"}`}>
                    {allIssuesResolved ? "Resolved" : "Open"}
                  </span>
                </button>
              </div>

              <div
                className={`rounded-2xl border p-4 text-xs leading-relaxed ${
                  br001Ready
                    ? "border-violet-200 bg-violet-50/70 text-violet-950"
                    : "border-amber-200 bg-amber-50/70 text-amber-950"
                }`}
              >
                {br001Ready ? (
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 size-4 shrink-0 text-violet-600" />
                    <div>
                      <strong>Ready for Business Owner Sign-Off:</strong> Gemini AI generates the executive sign-off summary and notifies the Business Owner to cast the final Approve or Reject decision.
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5">
                    <Lock className="mt-0.5 size-4 shrink-0 text-amber-700" />
                    <div>
                      <strong>Sign-Off Generation Blocked:</strong> Toggle both conditions above to complete. UATPilot refuses sign-off generation until every checklist item passes and all <code className="rounded bg-white px-1 py-0.5">uat-origin</code> issues are resolved.
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 5 Generated Interface Mockup Previews Gallery ── */}
      <section id="gallery" className="border-t border-slate-200 bg-white py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                Interface Showcase
              </span>
              <h2 className="mt-1.5 text-3xl font-semibold tracking-tight text-slate-900">
                Sample interface previews across every window
              </h2>
            </div>
            <p className="max-w-md text-sm text-slate-600">
              Click any preview card to inspect the Landing Page and the four interrelated role-themed interfaces at full scale.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PREVIEW_GALLERY.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLightboxItem(item)}
                className={`group overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-lg cursor-pointer ${
                  idx === 0 ? "sm:col-span-2 lg:col-span-1" : ""
                }`}
              >
                <div className="relative aspect-video w-full overflow-hidden bg-slate-100">
                  <img
                    src={item.src}
                    alt={`${item.title} UI Preview`}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    loading="lazy"
                  />
                  <span className="absolute right-3 top-3 inline-flex size-8 items-center justify-center rounded-full bg-slate-950/65 text-white opacity-0 backdrop-blur-xs transition-opacity group-hover:opacity-100">
                    <Maximize2 className="size-3.5" />
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 bg-white p-4">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-900">{item.title}</div>
                    <div className="truncate text-xs text-slate-500">{item.subtitle}</div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${item.badgeClass}`}>
                    {item.badge}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ── Architecture & Tech Stack Strip ── */}
      <section id="architecture" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Production-Ready Stack
              </div>
              <h3 className="mt-1 text-xl font-semibold text-slate-900">
                Built for enterprise traceability & speed
              </h3>
            </div>
            <div className="flex flex-wrap gap-2.5 text-xs font-medium text-slate-700">
              {[
                { icon: Sparkles, label: "Gemini 2.5 Flash" },
                { icon: Bug, label: "Jira REST + HMAC Webhooks" },
                { icon: Mail, label: "Brevo Notifications" },
                { icon: ShieldCheck, label: "Firebase Auth + RBAC" },
                { icon: Database, label: "PostgreSQL 15 + Redis 7" },
                { icon: Cpu, label: "React 18 + Express + Docker" },
              ].map((tech) => (
                <span
                  key={tech.label}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5"
                >
                  <tech.icon className="size-3.5 text-blue-600" />
                  {tech.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Closing CTA Footer ── */}
      <footer className="relative overflow-hidden bg-slate-950 py-16 text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            background: "linear-gradient(125deg, #1E3A8A 0%, #2563EB 45%, #7C3AED 100%)",
          }}
          aria-hidden
        />
        <div className="relative mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-xl bg-blue-600 text-white">
                <Check className="size-4" strokeWidth={3} />
              </span>
              <span className="text-lg font-bold tracking-tight">UATPilot</span>
            </div>
            <p className="mt-2 max-w-md text-sm text-slate-300">
              AI-powered UAT coordination & auditable release sign-off for Business Users, PM / BAs, Business Owners, and Admins.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/login"
              className="rounded-full border border-white/25 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10 transition-colors"
            >
              Sign in
            </Link>
            <Link
              to="/signup"
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-slate-100 transition-colors"
            >
              Create account <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </footer>

      {/* ── Lightbox Modal for Full-Scale Interface Preview ── */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => setLightboxItem(null)}
        >
          <div
            className="max-w-5xl w-full overflow-hidden rounded-2xl border border-white/15 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b px-5 py-3">
              <div className="flex items-center gap-2.5">
                <span className="text-sm font-semibold text-slate-900">{lightboxItem.title}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${lightboxItem.badgeClass}`}>
                  {lightboxItem.badge}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                aria-label="Close preview"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>
            <img
              src={lightboxItem.src}
              alt={`${lightboxItem.title} full preview`}
              className="w-full max-h-[80vh] object-contain bg-slate-100"
            />
          </div>
        </div>
      )}
    </div>
  );
}

function SidebarPreviewItem({
  icon: Icon,
  label,
  active,
  badge,
}: {
  icon: React.ElementType;
  label: string;
  active?: boolean;
  badge?: string;
}) {
  return (
    <div
      className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 transition-colors ${
        active
          ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold"
          : "text-sidebar-foreground/75"
      }`}
    >
      <span className="flex items-center gap-2">
        <Icon className={`size-3.5 ${active ? "text-primary" : "text-sidebar-foreground/50"}`} />
        <span>{label}</span>
      </span>
      {badge && (
        <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
          {badge}
        </span>
      )}
    </div>
  );
}

function MiniStat({ label, value, accent }: { label: string; value: string | number; accent?: boolean }) {
  return (
    <div className={`rounded-xl border bg-card p-3 shadow-xs ${accent ? "border-primary/30" : ""}`}>
      <div className={`text-xl font-semibold tabular ${accent ? "text-primary" : "text-foreground"}`}>
        {value}
      </div>
      <div className="mt-0.5 text-[11px] text-muted-foreground">{label}</div>
    </div>
  );
}
