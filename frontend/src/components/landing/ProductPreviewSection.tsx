import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FolderKanban,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { cn } from "@/lib/utils";

type PreviewTab = "overview" | "projects" | "signoff";

const SAMPLE_PROJECTS = [
  {
    name: "Customer Login & Password Reset",
    release: "Release 2026.1",
    completed: 21,
    total: 25,
    openIssues: 1,
    signoff: "In Progress",
    color: "bg-[#1E6B47]",
  },
  {
    name: "Policy Billing & Auto-Pay Portal",
    release: "Release 2026.2",
    completed: 34,
    total: 34,
    openIssues: 0,
    signoff: "Pending Approval",
    color: "bg-[#15803D]",
  },
  {
    name: "Claims Document Upload Flow",
    release: "Release 2026.3",
    completed: 16,
    total: 24,
    openIssues: 2,
    signoff: "Active Testing",
    color: "bg-orange-500",
  },
  {
    name: "Beneficiary Self-Service Update",
    release: "Release 2026.4",
    completed: 18,
    total: 20,
    openIssues: 0,
    signoff: "Pending Approval",
    color: "bg-[#4E9F76]",
  },
];

const WEEKLY_ACTIVITY = [
  { day: "Mon", passed: 12, inProgress: 8 },
  { day: "Tue", passed: 18, inProgress: 6 },
  { day: "Wed", passed: 24, inProgress: 7 },
  { day: "Thu", passed: 29, inProgress: 5 },
  { day: "Fri", passed: 36, inProgress: 4 },
];

export function ProductPreviewSection() {
  const [activeTab, setActiveTab] = useState<PreviewTab>("overview");

  return (
    <section id="preview" className="bg-[#F5F8F6] py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1E6B47]">
            Product Experience
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#0B1F16] sm:text-4xl">
            Experience Smarter UAT Management
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[#42544B]">
            Interactive preview showing how teams monitor projects, generated test cases, open
            issues, completion progress, and pending approvals.
          </p>
        </div>

        <div className="mt-14 overflow-hidden rounded-2xl border border-[#DCE6DF] bg-white shadow-[0_24px_60px_-15px_rgba(11,31,22,0.12)]">
          {/* Deep Forest Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DCE6DF] bg-[#0B1F16] px-5 py-4 text-white">
            <div className="flex items-center gap-3">
              <span className="flex size-8 items-center justify-center rounded-lg bg-[#1E6B47] text-white">
                <TrendingUp className="size-4 text-[#86EFAC]" aria-hidden />
              </span>
              <div>
                <p className="text-xs font-semibold text-white">
                  UATPilot Executive &amp; UAT Monitor
                </p>
                <p className="text-[11px] text-[#95B3A2]">Illustrative sample release data</p>
              </div>
            </div>

            <div
              className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 p-1"
              role="tablist"
              aria-label="Dashboard preview tabs"
            >
              {(
                [
                  { id: "overview", label: "Overview" },
                  { id: "projects", label: "Projects" },
                  { id: "signoff", label: "Sign-Off Gate" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                    activeTab === tab.id
                      ? "bg-white text-[#0B1F16] shadow-2xs"
                      : "text-[#CFE5D7] hover:text-white"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-5 sm:p-8">
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-xl border border-[#DCE6DF] bg-[#F5F8F6] p-4">
                <div className="flex items-center justify-between text-[#42544B]">
                  <span className="text-[11px] font-medium">Total UAT Projects</span>
                  <FolderKanban className="size-3.5 text-[#1E6B47]" aria-hidden />
                </div>
                <p className="mt-2 text-2xl font-semibold tabular text-[#0B1F16]">4</p>
                <p className="mt-1 text-[11px] text-[#64786E]">Active releases</p>
              </div>

              <div className="rounded-xl border border-[#DCE6DF] bg-[#F5F8F6] p-4">
                <div className="flex items-center justify-between text-[#42544B]">
                  <span className="text-[11px] font-medium">Generated Test Cases</span>
                  <ClipboardCheck className="size-3.5 text-[#1E6B47]" aria-hidden />
                </div>
                <p className="mt-2 text-2xl font-semibold tabular text-[#0B1F16]">103</p>
                <p className="mt-1 text-[11px] text-[#64786E]">BRD-traced items</p>
              </div>

              <div className="rounded-xl border border-[#DCE6DF] bg-[#F5F8F6] p-4">
                <div className="flex items-center justify-between text-[#42544B]">
                  <span className="text-[11px] font-medium">Completed Test Cases</span>
                  <CheckCircle2 className="size-3.5 text-[#15803D]" aria-hidden />
                </div>
                <p className="mt-2 text-2xl font-semibold tabular text-[#15803D]">89</p>
                <p className="mt-1 text-[11px] text-[#64786E]">Verified by testers</p>
              </div>

              <div className="rounded-xl border border-[#DCE6DF] bg-[#F5F8F6] p-4">
                <div className="flex items-center justify-between text-[#42544B]">
                  <span className="text-[11px] font-medium">Open Issues</span>
                  <AlertCircle className="size-3.5 text-orange-600" aria-hidden />
                </div>
                <p className="mt-2 text-2xl font-semibold tabular text-orange-700">3</p>
                <p className="mt-1 text-[11px] text-[#64786E]">Synced with Jira</p>
              </div>

              <div className="rounded-xl border border-[#DCE6DF] bg-[#F5F8F6] p-4">
                <div className="flex items-center justify-between text-[#42544B]">
                  <span className="text-[11px] font-medium">Pending Approvals</span>
                  <Clock className="size-3.5 text-[#1E6B47]" aria-hidden />
                </div>
                <p className="mt-2 text-2xl font-semibold tabular text-[#1E6B47]">2</p>
                <p className="mt-1 text-[11px] text-[#64786E]">Awaiting owner</p>
              </div>

              <div className="rounded-xl border border-[#C7DFCE] bg-[#EAF4EE] p-4">
                <div className="flex items-center justify-between text-[#1E6B47]">
                  <span className="text-[11px] font-medium">Completion Rate</span>
                  <ShieldCheck className="size-3.5 text-[#1E6B47]" aria-hidden />
                </div>
                <p className="mt-2 text-2xl font-semibold tabular text-[#1E6B47]">86%</p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#C7DFCE]">
                  <div className="h-full w-[86%] rounded-full bg-[#1E6B47]" />
                </div>
              </div>
            </div>

            {activeTab === "overview" && (
              <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="rounded-xl border border-[#DCE6DF] p-5 lg:col-span-7">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-[#0B1F16]">
                        Test Execution Breakdown
                      </h3>
                      <p className="text-xs text-[#64786E]">
                        Status distribution across 103 generated checklist items
                      </p>
                    </div>
                    <span className="text-xs font-semibold tabular text-[#0B1F16]">86% Passed</span>
                  </div>

                  <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-[#EEF5F0]">
                    <div className="bg-[#1E6B47]" style={{ width: "86%" }} />
                    <div className="bg-[#4E9F76]" style={{ width: "7%" }} />
                    <div className="bg-orange-500" style={{ width: "3%" }} />
                    <div className="bg-[#C7DFCE]" style={{ width: "4%" }} />
                  </div>

                  <div className="mt-3 flex flex-wrap gap-4 text-xs text-[#42544B]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-[#1E6B47]" /> Completed (89)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-[#4E9F76]" /> In Progress (7)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-orange-500" /> Issue Raised (3)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-[#C7DFCE]" /> Pending (4)
                    </span>
                  </div>

                  <div className="mt-6 border-t border-[#EEF5F0] pt-5">
                    <p className="text-xs font-semibold text-[#0B1F16]">Daily Verification Trend</p>
                    <div className="mt-4 grid h-32 grid-cols-5 items-end gap-3">
                      {WEEKLY_ACTIVITY.map((d) => (
                        <div
                          key={d.day}
                          className="flex h-full flex-col items-center justify-end gap-1.5"
                        >
                          <div className="flex h-24 w-full max-w-[38px] items-end gap-1">
                            <div
                              className="flex-1 rounded-t bg-[#1E6B47]"
                              style={{ height: `${Math.min(100, d.passed * 2.5)}%` }}
                            />
                            <div
                              className="w-2.5 rounded-t bg-[#78C299]"
                              style={{ height: `${Math.min(100, d.inProgress * 7)}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-medium text-[#64786E]">{d.day}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#DCE6DF] p-5 lg:col-span-5">
                  <h3 className="text-sm font-semibold text-[#0B1F16]">Project Completion</h3>
                  <p className="text-xs text-[#64786E]">Real-time progress per release</p>
                  <div className="mt-4 space-y-4">
                    {SAMPLE_PROJECTS.map((proj) => {
                      const pct = Math.round((proj.completed / proj.total) * 100);
                      return (
                        <div key={proj.name} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="truncate pr-2 font-medium text-[#0B1F16]">
                              {proj.name}
                            </span>
                            <span className="shrink-0 font-semibold tabular text-[#0B1F16]">
                              {pct}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EEF5F0]">
                            <div
                              className={`h-full rounded-full ${proj.color}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-[#64786E]">
                            <span>
                              {proj.completed}/{proj.total} tests · {proj.openIssues} open issue(s)
                            </span>
                            <span>{proj.signoff}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeTab === "projects" && (
              <div className="mt-6 overflow-x-auto rounded-xl border border-[#DCE6DF]">
                <table className="w-full min-w-[600px] text-left text-xs">
                  <thead className="border-b border-[#DCE6DF] bg-[#F5F8F6] text-[#42544B]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Project</th>
                      <th className="px-4 py-3 font-semibold">Release</th>
                      <th className="px-4 py-3 font-semibold">Tests</th>
                      <th className="px-4 py-3 font-semibold">Open Issues</th>
                      <th className="px-4 py-3 font-semibold">Completion</th>
                      <th className="px-4 py-3 font-semibold">Stage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF5F0]">
                    {SAMPLE_PROJECTS.map((proj) => {
                      const pct = Math.round((proj.completed / proj.total) * 100);
                      return (
                        <tr key={proj.name} className="hover:bg-[#F5F8F6]">
                          <td className="px-4 py-3 font-semibold text-[#0B1F16]">{proj.name}</td>
                          <td className="px-4 py-3 text-[#42544B]">{proj.release}</td>
                          <td className="px-4 py-3 tabular text-[#0B1F16]">
                            {proj.completed} / {proj.total}
                          </td>
                          <td className="px-4 py-3 tabular">
                            <span
                              className={
                                proj.openIssues > 0
                                  ? "font-semibold text-orange-700"
                                  : "text-[#64786E]"
                              }
                            >
                              {proj.openIssues}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-semibold tabular text-[#0B1F16]">{pct}%</td>
                          <td className="px-4 py-3">
                            <span className="rounded-full bg-[#EAF4EE] px-2.5 py-0.5 font-medium text-[#1E6B47]">
                              {proj.signoff}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === "signoff" && (
              <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="rounded-xl border border-[#C7DFCE] bg-[#EAF4EE]/60 p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1E6B47]">
                      BR-001 Validation Passed
                    </span>
                    <span className="rounded-full bg-[#1E6B47] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      Ready for Approval
                    </span>
                  </div>
                  <h3 className="mt-3 text-base font-semibold text-[#0B1F16]">
                    Policy Billing &amp; Auto-Pay Portal — Release 2026.2
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#42544B]">
                    All 34 checklist items have been completed and verified by assigned Business Users.
                    Zero open or assigned UAT issues remain in Jira. AI executive summary generated
                    and awaiting explicit Business Owner review.
                  </p>
                </div>

                <div className="rounded-xl border border-[#DCE6DF] bg-[#F5F8F6] p-5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1E6B47]">
                    BR-002 Human Approval Gate
                  </span>
                  <h3 className="mt-3 text-base font-semibold text-[#0B1F16]">
                    Business Owner Decision Required
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#42544B]">
                    UATPilot never auto-approves releases. Only a Business Owner can record an
                    Approved or Rejected decision (with mandatory rejection reasons for rework
                    tracking), logged permanently in the audit trail.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
