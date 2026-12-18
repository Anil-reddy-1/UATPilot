import {
  ArrowRight,
  BellRing,
  Bug,
  CheckCircle2,
  FileText,
  GitBranch,
  LayoutDashboard,
  ScrollText,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

const SUPPORTING_FEATURES = [
  {
    id: "brd-traceability",
    title: "Requirements and BRD Management",
    description:
      "Organize UAT projects and BRD documents in one place, structure checklist groups, and maintain direct traceability from every test item back to its BRD clause.",
    icon: FileText,
    iconColor: "text-[#0B1F16]",
    tag: "Strict Traceability",
  },
  {
    id: "issue-management",
    title: "Intelligent Issue Management",
    description:
      "Allow Business Users to raise issues directly from checklist items with severity levels, screenshot evidence, and AI-assisted description refinement.",
    icon: Bug,
    iconColor: "text-orange-700",
    tag: "Severity & Evidence",
  },
  {
    id: "automated-reminders",
    title: "Automated Reminders",
    description:
      "Redis-backed scheduling and background workers track approaching deadlines, send 2-day and final-day Brevo email alerts, and deliver in-app notifications.",
    icon: BellRing,
    iconColor: "text-amber-700",
    tag: "Redis + Brevo",
  },
  {
    id: "sign-off",
    title: "UAT Sign-Off Management",
    description:
      "Server-enforced BR-001 validation ensures every checklist item is completed and UAT issues are resolved before generating an AI summary for Business Owner approval.",
    icon: ShieldCheck,
    iconColor: "text-[#1E6B47]",
    tag: "BR-001 & BR-002",
  },
  {
    id: "audit-trail",
    title: "Audit Trail",
    description:
      "Record BRD uploads, checklist generation, assignments, status transitions, issue syncs, reminders, and sign-off decisions with timestamps in PostgreSQL.",
    icon: ScrollText,
    iconColor: "text-[#0B1F16]",
    tag: "Full Traceability",
  },
  {
    id: "dashboard",
    title: "Centralized UAT Dashboard",
    description:
      "Role-scoped workspaces for PM/BAs, Business Users, Business Owners, and Admins—including project chat, email notifications, and live completion metrics.",
    icon: LayoutDashboard,
    iconColor: "text-[#1E6B47]",
    tag: "4 Role Workspaces",
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className="bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1E6B47]">
              Platform Capabilities
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#0B1F16] sm:text-4xl">
              Everything You Need to Simplify UAT
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-[#42544B] sm:text-base">
            Purpose-built around UAT coordination—connecting business requirements, stakeholder
            testing, Jira tracking, and auditable human sign-off.
          </p>
        </div>

        {/* Asymmetric Top Bento: 2 Visual Flagship Capabilities */}
        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Flagship Card 1 */}
          <div
            id="ai-generation"
            className="group flex flex-col justify-between rounded-2xl border border-[#DCE6DF] bg-[#F5F8F6] p-7 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#1E6B47]/40 hover:shadow-md"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex size-10 items-center justify-center rounded-xl border border-[#DCE6DF] bg-white text-[#1E6B47] shadow-2xs">
                  <Sparkles className="size-4.5" aria-hidden />
                </span>
                <span className="rounded-full border border-[#C7DFCE] bg-[#EAF4EE] px-3 py-0.5 text-[11px] font-semibold text-[#1E6B47]">
                  Gemini 2.5 Flash
                </span>
              </div>

              <h3 className="mt-5 text-xl font-semibold tracking-tight text-[#0B1F16]">
                AI-Powered Test Case Generation
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#42544B]">
                Upload BRDs (PDF, DOCX, TXT, or MD) and generate business-readable test scenarios
                using Google Gemini 2.5 Flash, linked to source requirement references.
              </p>
            </div>

            <div className="mt-6 rounded-xl border border-[#DCE6DF] bg-white p-4">
              <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-11">
                <div className="rounded-lg border border-[#DCE6DF] bg-[#F5F8F6] p-3 sm:col-span-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64786E]">
                    Input BRD
                  </p>
                  <p className="mt-1 truncate text-xs font-semibold text-[#0B1F16]">
                    Login_Spec.pdf
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#42544B]">Clause AC-2.1</p>
                </div>

                <div className="flex items-center justify-center sm:col-span-3">
                  <div className="relative flex w-full items-center justify-center">
                    <div className="h-0.5 w-full overflow-hidden rounded-full bg-[#DCE6DF]">
                      <div className="animate-uat-pulse-travel h-full w-1/3 rounded-full bg-[#1E6B47]" />
                    </div>
                    <span className="absolute inline-flex items-center gap-1 rounded-full border border-[#C7DFCE] bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#1E6B47] shadow-2xs">
                      <Sparkles className="size-2.5" aria-hidden />
                      Gemini
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 sm:col-span-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#1E6B47]">
                    Plain-Business Test
                  </p>
                  <p className="mt-1 text-xs font-semibold text-[#0B1F16]">
                    Single-use reset check
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#1E6B47]">
                    <CheckCircle2 className="size-3" aria-hidden />
                    Traced to AC-2.1
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Flagship Card 2 */}
          <div className="group flex flex-col justify-between rounded-2xl border border-[#DCE6DF] bg-[#F5F8F6] p-7 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#1E6B47]/40 hover:shadow-md">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex size-10 items-center justify-center rounded-xl border border-[#DCE6DF] bg-white text-[#1E6B47] shadow-2xs">
                  <GitBranch className="size-4.5" aria-hidden />
                </span>
                <span className="rounded-full border border-orange-200/80 bg-orange-50 px-3 py-0.5 text-[11px] font-semibold text-orange-700">
                  uat-origin Tagging
                </span>
              </div>

              <h3 className="mt-5 text-xl font-semibold tracking-tight text-[#0B1F16]">
                Jira Integration
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#42544B]">
                Automatically create Jira issues tagged with uat-origin to separate UAT findings
                from QA defects, and sync resolution updates via webhooks and background checks.
              </p>
            </div>

            <div className="mt-6 rounded-xl border border-[#DCE6DF] bg-white p-4">
              <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-11">
                <div className="rounded-lg border border-orange-200 bg-orange-50/50 p-3 sm:col-span-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-orange-700">
                    Tester Reports Issue
                  </p>
                  <p className="mt-1 text-xs font-semibold text-[#0B1F16]">Severity: High</p>
                  <p className="mt-0.5 text-[11px] text-[#42544B]">Linked to checklist row</p>
                </div>

                <div className="flex items-center justify-center sm:col-span-3">
                  <div className="relative flex w-full items-center justify-center">
                    <div className="h-0.5 w-full overflow-hidden rounded-full bg-[#DCE6DF]">
                      <div className="animate-uat-pulse-travel h-full w-1/3 rounded-full bg-orange-500" />
                    </div>
                    <span className="absolute inline-flex items-center gap-1 rounded-full border border-[#DCE6DF] bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#0B1F16] shadow-2xs">
                      Webhook
                      <ArrowRight className="size-2.5" aria-hidden />
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-[#DCE6DF] bg-[#F5F8F6] p-3 sm:col-span-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64786E]">
                    Jira Ticket Created
                  </p>
                  <p className="mt-1 text-xs font-semibold text-[#0B1F16]">UAT-1 · Synced</p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#1E6B47]">label: uat-origin</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Supporting 6-Capability Grid */}
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {SUPPORTING_FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                id={feature.id}
                key={feature.title}
                className="group flex flex-col justify-between rounded-2xl border border-[#DCE6DF] bg-white p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#1E6B47]/40 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex size-9.5 items-center justify-center rounded-lg border border-[#DCE6DF] bg-[#F5F8F6] transition-colors group-hover:bg-white">
                      <Icon className={`size-4.5 ${feature.iconColor}`} aria-hidden />
                    </span>
                    <span className="rounded-full border border-[#DCE6DF] bg-[#F5F8F6] px-2.5 py-0.5 text-[11px] font-medium text-[#42544B]">
                      {feature.tag}
                    </span>
                  </div>

                  <h3 className="mt-5 text-[15.5px] font-semibold tracking-tight text-[#0B1F16]">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#42544B]">
                    {feature.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
