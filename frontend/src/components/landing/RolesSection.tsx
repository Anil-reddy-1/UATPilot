import { useState } from "react";
import {
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Settings,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";

type RoleId = "pm_ba" | "business_user" | "business_owner" | "admin";

interface RoleSpec {
  id: RoleId;
  label: string;
  subtitle: string;
  headline: string;
  summary: string;
  icon: typeof Briefcase;
  accentBadge: string;
  permissions: string[];
  workspaceSample: {
    title: string;
    metricLabel: string;
    metricValue: string;
    items: { label: string; badge: string; tone: "blue" | "cyan" | "orange" | "slate" | "dark" }[];
  };
}

const ROLES: RoleSpec[] = [
  {
    id: "pm_ba",
    label: "PM / BA",
    subtitle: "Coordinate releases & checklists",
    headline: "Upload BRDs once, organize groups, and stop chasing spreadsheets.",
    summary:
      "Project Managers and Business Analysts run multiple projects in parallel—generating plain-business checklists from BRDs, grouping tests, assigning owners, and monitoring completion before requesting sign-off.",
    icon: Briefcase,
    accentBadge: "bg-[#EDF3FB] text-[#1D4ED8] border-blue-200",
    permissions: [
      "Upload BRDs (PDF, DOCX, TXT, MD) and trigger Gemini checklist generation",
      "Edit descriptions, group tests, assign Business Users, and set due dates",
      "Track real-time completion, overdue items, and project chat",
      "Request BR-001 gated executive sign-off summaries",
    ],
    workspaceSample: {
      title: "PM / BA Control View",
      metricLabel: "Active Releases",
      metricValue: "4 Projects",
      items: [
        { label: "Customer Login BRD → 25 checklist items generated", badge: "Active", tone: "blue" },
        { label: "Auto-reset passed items when description edited", badge: "Protected", tone: "dark" },
        { label: "Combined 5-min email digest sent to assigned testers", badge: "Brevo", tone: "slate" },
      ],
    },
  },
  {
    id: "business_user",
    label: "Business User",
    subtitle: "Execute plain-English UAT",
    headline: "Focus purely on testing—never decode technical QA jargon.",
    summary:
      "Business testers log into a clean task queue showing only their assigned items in plain business language. They validate staging builds, attach evidence, and raise Jira-linked issues with one click.",
    icon: UserCheck,
    accentBadge: "bg-sky-50 text-[#0284C7] border-sky-200",
    permissions: [
      "View and update assigned checklist items (Pending → In Progress → Completed / Blocked)",
      "Add testing notes and evidence links directly on each item",
      "Raise UAT issues with severity levels that auto-create Jira uat-origin tickets",
      "Receive automated 2-day and final-day deadline reminders",
    ],
    workspaceSample: {
      title: "Tester Execution Queue",
      metricLabel: "Assigned to You",
      metricValue: "8 Tests",
      items: [
        { label: "Verify single-use password reset link expires cleanly", badge: "Completed", tone: "cyan" },
        { label: "Error message missing on expired token submission", badge: "UAT-1 Raised", tone: "orange" },
        { label: "Confirm beneficiary confirmation email arrives", badge: "In Progress", tone: "blue" },
      ],
    },
  },
  {
    id: "business_owner",
    label: "Business Owner",
    subtitle: "Review & grant final sign-off",
    headline: "Approve or reject releases with verified evidence—never automated away.",
    summary:
      "Business Owners get distraction-free read-only visibility into UAT completion. Once BR-001 confirms zero open issues and 100% completion, they review the AI summary and record the final human decision.",
    icon: ShieldCheck,
    accentBadge: "bg-[#F5F8FC] text-[#07152E] border-[#D8E2F0]",
    permissions: [
      "Read-only visibility into project checklists, test coverage, and audit history",
      "Review AI-drafted executive sign-off summaries and Jira resolution history",
      "Approve releases (locking the checklist) or Reject with mandatory reason",
      "Automatic withdrawal alert if any checklist item changes mid-review",
    ],
    workspaceSample: {
      title: "Business Owner Decision Desk",
      metricLabel: "Awaiting Decision",
      metricValue: "2 Sign-Offs",
      items: [
        { label: "BR-001 Check: 34/34 tests completed, 0 open Jira issues", badge: "Verified", tone: "cyan" },
        { label: "Policy Billing & Auto-Pay Release 2026.2 summary ready", badge: "Approve / Reject", tone: "dark" },
        { label: "Decision permanently timestamped in audit log", badge: "BR-002", tone: "slate" },
      ],
    },
  },
  {
    id: "admin",
    label: "Admin",
    subtitle: "Users, integrations & audit",
    headline: "Govern access, verify integrations, and inspect every audit event.",
    summary:
      "System Administrators manage user accounts and role assignments, verify live health for Gemini, Jira webhooks, and Brevo email, reassign project PMs, and inspect the complete PostgreSQL audit trail.",
    icon: Settings,
    accentBadge: "bg-orange-50 text-orange-800 border-orange-200",
    permissions: [
      "Create, update, and assign roles across Admin, PM/BA, Business Owner, and Business User",
      "Inspect live status and configure Gemini AI, Jira, and Brevo integrations",
      "View platform-wide metrics and reassign project ownership when needed",
      "Search and audit every checklist edit, issue transition, and sign-off decision",
    ],
    workspaceSample: {
      title: "Admin Governance & Health",
      metricLabel: "Integrations",
      metricValue: "Connected",
      items: [
        { label: "Jira REST API + signed webhook listener active", badge: "Healthy", tone: "cyan" },
        { label: "Brevo SMTP & reminder scheduler operational", badge: "Healthy", tone: "blue" },
        { label: "PostgreSQL audit log capturing all project events", badge: "Audited", tone: "dark" },
      ],
    },
  },
];

const BADGE_TONES = {
  blue: "bg-[#EDF3FB] text-[#1D4ED8]",
  cyan: "bg-sky-50 text-[#0284C7]",
  dark: "bg-[#07152E] text-white",
  orange: "bg-orange-50 text-orange-700",
  slate: "bg-[#F5F8FC] text-slate-600",
};

export function RolesSection() {
  const [selectedId, setSelectedId] = useState<RoleId>("pm_ba");
  const activeRole = ROLES.find((r) => r.id === selectedId) ?? ROLES[0];

  return (
    <section id="roles" className="bg-[#F5F8FC] py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1D4ED8]">
            Role-Based Workspaces
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#07152E] sm:text-4xl">
            Four Roles. One Source of Truth.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Every stakeholder sees the exact tools, permissions, and status they need—nothing more,
            nothing missing.
          </p>
        </div>

        {/* Role Selector Tabs */}
        <div
          className="mt-12 grid grid-cols-2 gap-3 lg:grid-cols-4"
          role="tablist"
          aria-label="UATPilot user roles"
        >
          {ROLES.map((role) => {
            const Icon = role.icon;
            const isSelected = role.id === selectedId;
            return (
              <button
                key={role.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedId(role.id)}
                className={cn(
                  "flex items-start gap-3 rounded-xl border p-4 text-left transition-all cursor-pointer",
                  isSelected
                    ? "border-[#07152E] bg-[#07152E] text-white shadow-md"
                    : "border-[#D8E2F0] bg-white text-[#07152E] hover:border-[#1D4ED8]/40"
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg",
                    isSelected ? "bg-white/10 text-[#38BDF8]" : "bg-[#EDF3FB] text-[#1D4ED8]"
                  )}
                >
                  <Icon className="size-4.5" aria-hidden />
                </span>
                <span>
                  <span className="block text-sm font-semibold">{role.label}</span>
                  <span
                    className={cn(
                      "mt-0.5 block text-xs",
                      isSelected ? "text-[#CBD5E1]" : "text-slate-500"
                    )}
                  >
                    {role.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Role Panel */}
        <div className="mt-6 grid grid-cols-1 gap-8 rounded-2xl border border-[#D8E2F0] bg-white p-6 shadow-xs sm:p-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6">
            <span
              className={cn(
                "inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold",
                activeRole.accentBadge
              )}
            >
              {activeRole.label} Workspace
            </span>
            <h3 className="mt-4 text-2xl font-semibold tracking-tight text-[#07152E]">
              {activeRole.headline}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">{activeRole.summary}</p>

            <ul className="mt-6 space-y-2.5">
              {activeRole.permissions.map((perm) => (
                <li key={perm} className="flex items-start gap-2.5 text-sm text-[#07152E]">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#1D4ED8]" aria-hidden />
                  <span>{perm}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-xl border border-[#D8E2F0] bg-[#F5F8FC]">
              <div className="flex items-center justify-between border-b border-[#D8E2F0] bg-white px-4 py-3">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="size-4 text-[#1D4ED8]" aria-hidden />
                  <span className="text-xs font-semibold text-[#07152E]">
                    {activeRole.workspaceSample.title}
                  </span>
                </div>
                <span className="rounded-full bg-[#F5F8FC] px-2.5 py-0.5 text-[11px] font-semibold text-[#07152E] ring-1 ring-[#D8E2F0]">
                  {activeRole.workspaceSample.metricLabel}:{" "}
                  <strong className="text-[#1D4ED8]">
                    {activeRole.workspaceSample.metricValue}
                  </strong>
                </span>
              </div>

              <div className="divide-y divide-[#D8E2F0]/60 p-2">
                {activeRole.workspaceSample.items.map((item) => (
                  <div
                    key={item.label}
                    className="my-1.5 flex items-center justify-between gap-3 rounded-lg border border-[#D8E2F0]/80 bg-white px-3.5 py-3 first:mt-0 last:mb-0"
                  >
                    <span className="text-xs font-medium text-[#07152E]">{item.label}</span>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                        BADGE_TONES[item.tone]
                      )}
                    >
                      {item.badge}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
