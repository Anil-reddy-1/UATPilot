import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Bug,
  Check,
  CheckCircle2,
  ClipboardList,
  FileText,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";

type HeroStage = "brd" | "execution" | "signoff";

const STAGE_OPTIONS: { id: HeroStage; step: string; label: string }[] = [
  { id: "brd", step: "01", label: "BRD → Checklist" },
  { id: "execution", step: "02", label: "Testing & Jira" },
  { id: "signoff", step: "03", label: "Owner Sign-Off" },
];

export function HeroSection() {
  const [stage, setStage] = useState<HeroStage>("execution");

  return (
    <section className="relative -mt-[68px] overflow-hidden bg-[#0B1F16] pt-28 pb-20 text-white sm:pt-36 sm:pb-24 lg:pt-40 lg:pb-28">
      {/* Sculpted Forest-Emerald Backdrop (User Palette) */}
      <img
        src="/images/emerald-ribbon.jpg"
        alt=""
        aria-hidden
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80 select-none"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B1F16]/92 via-[#0B1F16]/72 to-[#0B1F16]/55"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Left Column: High-Contrast Editorial Copy */}
          <div className="animate-uat-fade-up lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 backdrop-blur-xs">
              <span className="size-1.5 rounded-full bg-[#86EFAC]" aria-hidden />
              <span className="text-xs font-medium text-[#DDECE2]">
                <strong className="font-semibold text-white">UATPilot</strong> · AI-Powered UAT
                Coordination and Sign-Off Assistant
              </span>
            </div>

            <h1 className="mt-6 text-4xl font-semibold tracking-[-0.035em] text-white sm:text-5xl lg:text-[3.35rem] lg:leading-[1.08]">
              Transform UAT Management with AI-Powered Intelligence
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#C6DCD0] sm:text-[17px]">
              Turn dense Business Requirement Documents into plain-business test checklists, route
              UAT issues cleanly into Jira, and reach auditable Business Owner sign-off without
              spreadsheets or status chasing.
            </p>

            {/* Primary CTAs */}
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                to="/signup"
                className="inline-flex h-11.5 items-center justify-center gap-2 rounded-full bg-white px-7 text-sm font-semibold text-[#0B1F16] shadow-sm transition-all hover:-translate-y-0.5 hover:bg-[#EAF4EE]"
              >
                Get Started
                <ArrowRight className="size-4 text-[#1E6B47]" aria-hidden />
              </Link>

              <Link
                to="/features"
                className="inline-flex h-11.5 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-7 text-sm font-medium text-white backdrop-blur-xs transition-colors hover:bg-white/15"
              >
                Explore Features
              </Link>
            </div>

            {/* Governance Pillars Strip */}
            <div className="mt-10 grid grid-cols-2 gap-4 border-t border-white/15 pt-7 sm:grid-cols-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#95B3A2]">
                  AI Drafting
                </p>
                <p className="mt-1 text-xs font-semibold text-white">Gemini 2.5 Flash</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#95B3A2]">
                  Defect Sync
                </p>
                <p className="mt-1 text-xs font-semibold text-white">Jira uat-origin</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#95B3A2]">
                  Release Gate
                </p>
                <p className="mt-1 text-xs font-semibold text-white">BR-001 &amp; BR-002</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#95B3A2]">
                  Compliance
                </p>
                <p className="mt-1 text-xs font-semibold text-white">Full Audit Trail</p>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Light Workspace Card anchored on Dark Emerald */}
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-white/15 bg-white text-[#0B1F16] shadow-[0_28px_70px_-15px_rgba(0,0,0,0.45)]">
              {/* Top Window Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE6DF] bg-[#112A1F] px-4 py-3 text-white">
                <div className="flex items-center gap-2">
                  <span className="flex size-5.5 items-center justify-center rounded bg-[#1E6B47] text-white">
                    <Check className="size-3.5 text-[#86EFAC]" strokeWidth={3} aria-hidden />
                  </span>
                  <span className="text-xs font-semibold tracking-tight">
                    Flow Test App · Release 2026.1
                  </span>
                </div>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-[#CFE5D7]">
                  Interactive Preview
                </span>
              </div>

              {/* Stage Switcher Tabs */}
              <div
                className="grid grid-cols-3 gap-1.5 border-b border-[#DCE6DF] bg-[#F5F8F6] p-1.5"
                role="tablist"
                aria-label="UAT lifecycle preview stages"
              >
                {STAGE_OPTIONS.map((item) => {
                  const active = stage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStage(item.id)}
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-all cursor-pointer",
                        active
                          ? "bg-white text-[#0B1F16] shadow-xs ring-1 ring-[#DCE6DF]"
                          : "text-[#42544B] hover:text-[#0B1F16]"
                      )}
                    >
                      <span
                        className={cn(
                          "font-mono text-[10px] font-semibold",
                          active ? "text-[#1E6B47]" : "text-[#64786E]"
                        )}
                      >
                        {item.step}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Dynamic Workspace Content */}
              <div className="p-5 sm:p-6">
                {stage === "brd" && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileText className="size-4 text-[#1E6B47]" aria-hidden />
                        <span className="text-xs font-semibold text-[#0B1F16]">
                          Customer_Login_Password_Reset_BRD.pdf
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF5F0] px-2.5 py-0.5 text-[11px] font-medium text-[#1E6B47]">
                        <Sparkles className="size-3" aria-hidden />
                        Gemini 2.5 Flash
                      </span>
                    </div>

                    <div className="rounded-xl border border-[#DCE6DF] bg-[#F5F8F6] p-3.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64786E]">
                        Source Requirement · Clause AC-2.1
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#42544B]">
                        &ldquo;Password reset tokens must expire after 15 minutes or immediately
                        upon first successful redemption, displaying an actionable message if reused.&rdquo;
                      </p>
                    </div>

                    <div className="flex items-center gap-2 px-2">
                      <div className="h-px flex-1 bg-[#DCE6DF]" />
                      <span className="text-[11px] font-medium text-[#1E6B47]">
                        Converted to plain-business tests
                      </span>
                      <div className="h-px flex-1 bg-[#DCE6DF]" />
                    </div>

                    <div className="divide-y divide-[#EEF5F0] rounded-xl border border-[#DCE6DF] bg-white">
                      <div className="flex items-start justify-between gap-3 p-3.5">
                        <div>
                          <span className="font-mono text-[10px] font-semibold text-[#1E6B47]">
                            REF: AC-2.1
                          </span>
                          <p className="mt-0.5 text-xs font-medium text-[#0B1F16]">
                            Confirm reset link works once and fails cleanly if clicked a second time
                          </p>
                        </div>
                        <span className="shrink-0 rounded-md bg-[#EEF5F0] px-2 py-0.5 text-[11px] font-medium text-[#1E6B47]">
                          Ready
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-3 p-3.5">
                        <div>
                          <span className="font-mono text-[10px] font-semibold text-[#1E6B47]">
                            REF: AC-2.2
                          </span>
                          <p className="mt-0.5 text-xs font-medium text-[#0B1F16]">
                            Verify user receives clear guidance when submitting an expired reset link
                          </p>
                        </div>
                        <span className="shrink-0 rounded-md bg-[#F5F8F6] px-2 py-0.5 text-[11px] font-medium text-[#42544B]">
                          Assigned
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {stage === "execution" && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wider text-[#64786E]">
                          Customer Login &amp; Password Reset
                        </p>
                        <h2 className="text-sm font-semibold text-[#0B1F16]">
                          Live Checklist &amp; Jira Defect Sync
                        </h2>
                      </div>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <CheckCircle2 className="size-3.5" aria-hidden />
                        21 / 25 Passed
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="rounded-xl border border-[#DCE6DF] bg-[#F5F8F6] p-3">
                        <p className="text-[11px] text-[#64786E]">Completion</p>
                        <p className="mt-1 text-lg font-semibold tabular text-[#0B1F16]">84%</p>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#DCE6DF]">
                          <div className="h-full w-[84%] rounded-full bg-[#1E6B47]" />
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#DCE6DF] bg-[#F5F8F6] p-3">
                        <p className="text-[11px] text-[#64786E]">Jira UAT Issues</p>
                        <p className="mt-1 text-lg font-semibold tabular text-orange-700">1 Open</p>
                        <p className="mt-0.5 text-[10px] font-medium text-[#64786E]">
                          UAT-1 · uat-origin
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#DCE6DF] bg-[#F5F8F6] p-3">
                        <p className="text-[11px] text-[#64786E]">Deadline Alerts</p>
                        <p className="mt-1 text-lg font-semibold tabular text-[#1E6B47]">Active</p>
                        <p className="mt-0.5 text-[10px] font-medium text-[#64786E]">
                          Brevo reminders
                        </p>
                      </div>
                    </div>

                    <div className="divide-y divide-[#EEF5F0] rounded-xl border border-[#DCE6DF] bg-white text-xs">
                      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <div className="flex min-w-0 items-center gap-2">
                          <ClipboardList className="size-3.5 shrink-0 text-[#1E6B47]" aria-hidden />
                          <span className="truncate font-medium text-[#0B1F16]">
                            Verify valid credentials route users to their role dashboard
                          </span>
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
                          Completed
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <div className="flex min-w-0 items-center gap-2">
                          <Bug className="size-3.5 shrink-0 text-orange-600" aria-hidden />
                          <span className="truncate font-medium text-[#0B1F16]">
                            Confirm expired reset token displays clear guidance message
                          </span>
                        </div>
                        <span className="shrink-0 rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-medium text-orange-700">
                          UAT-1 Open
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <div className="flex min-w-0 items-center gap-2">
                          <ShieldCheck className="size-3.5 shrink-0 text-[#1E6B47]" aria-hidden />
                          <span className="truncate font-medium text-[#0B1F16]">
                            Validate sign-off summary requires Business Owner decision
                          </span>
                        </div>
                        <span className="shrink-0 rounded-full bg-[#EEF5F0] px-2.5 py-0.5 text-[11px] font-medium text-[#1E6B47]">
                          In Progress
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {stage === "signoff" && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="size-4 text-[#1E6B47]" aria-hidden />
                        <span className="text-xs font-semibold text-[#0B1F16]">
                          Release Readiness &amp; Human Approval Gate
                        </span>
                      </div>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                        BR-001 Passed
                      </span>
                    </div>

                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="size-4 text-[#1E6B47]" aria-hidden />
                          <span className="font-medium text-[#0B1F16]">25 / 25 tests passed</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="size-4 text-[#1E6B47]" aria-hidden />
                          <span className="font-medium text-[#0B1F16]">0 open Jira UAT issues</span>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#DCE6DF] bg-[#F5F8F6] p-3.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64786E]">
                        AI Executive Sign-Off Summary (Drafted for Owner)
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#42544B]">
                        All acceptance criteria for Customer Login &amp; Password Reset were
                        verified across 4 checklist groups. One Jira defect (UAT-1) was resolved and
                        retested before sign-off generation.
                      </p>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-[#DCE6DF] bg-white px-4 py-3">
                      <div className="flex items-center gap-2 text-xs text-[#42544B]">
                        <Lock className="size-3.5 text-[#0B1F16]" aria-hidden />
                        <span>BR-002: Business Owner decision locks checklist</span>
                      </div>
                      <span className="rounded-full bg-[#0B1F16] px-3 py-1 text-[11px] font-semibold text-white">
                        Ready for Approval
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
