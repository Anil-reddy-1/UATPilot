import { CheckCircle2, Eye, Lock, ShieldCheck, Sparkles, Users } from "lucide-react";

const REASONS = [
  {
    title: "AI-Driven Efficiency",
    description:
      "Transform dense Business Requirement Documents into plain-language UAT test scenarios in seconds, eliminating manual spreadsheet drafting.",
    icon: Sparkles,
    iconColor: "text-[#38BDF8]",
  },
  {
    title: "Centralized Collaboration",
    description:
      "Unite PM/BAs, Business Users, Business Owners, and Admins in project-scoped workspaces with shared project chat, direct email, and alerts.",
    icon: Users,
    iconColor: "text-[#7DD3FC]",
  },
  {
    title: "Improved Visibility",
    description:
      "Track real-time test progress, screenshot evidence, Jira-synced UAT defects, and complete audit logs without chasing status updates.",
    icon: Eye,
    iconColor: "text-[#67E8F9]",
  },
  {
    title: "Faster UAT Sign-Off",
    description:
      "Automated BR-001 readiness checks and AI-drafted executive summaries help Business Owners review evidence and approve releases confidently.",
    icon: CheckCircle2,
    iconColor: "text-[#38BDF8]",
  },
];

const GOVERNANCE_RULES = [
  {
    code: "BR-001",
    title: "Server-Enforced Release Gate",
    detail:
      "Blocks sign-off generation until 100% of checklist items pass and zero UAT issues remain open.",
  },
  {
    code: "BR-002",
    title: "Human-Only Final Approval",
    detail:
      "UATPilot drafts summaries—only an authorized Business Owner can approve or reject a release.",
  },
  {
    code: "BR-003",
    title: "Jira UAT Defect Isolation",
    detail:
      "Every business-reported issue carries the uat-origin tag, keeping UAT findings separate from QA bugs.",
  },
];

export function WhyChooseSection() {
  return (
    <section className="relative overflow-hidden bg-[#07152E] py-20 sm:py-24 text-white">
      <img
        src="/images/blue-gradient.jpg"
        alt=""
        aria-hidden
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 select-none"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#07152E]/95 via-[#07152E]/88 to-[#07152E]/95"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#38BDF8]">
              Enterprise Value &amp; Governance
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-white sm:text-4xl">
              Why Teams Choose UATPilot
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-[#CBD5E1] sm:text-base">
            Replace fragmented spreadsheets and manual follow-ups with structured, auditable UAT
            execution.
          </p>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-white/15 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
          {REASONS.map((reason) => {
            const Icon = reason.icon;
            return (
              <div
                key={reason.title}
                className="bg-[#07152E]/95 p-7 transition-colors duration-200 hover:bg-[#0D2147]"
              >
                <span className="inline-flex size-10 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06]">
                  <Icon className={`size-4.5 ${reason.iconColor}`} aria-hidden />
                </span>
                <h3 className="mt-6 text-[16px] font-semibold tracking-tight text-white">
                  {reason.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#CBD5E1]">
                  {reason.description}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {GOVERNANCE_RULES.map((rule) => (
            <div
              key={rule.code}
              className="flex items-start gap-3.5 rounded-xl border border-white/15 bg-[#0B1F44]/85 p-5 backdrop-blur-xs"
            >
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[#38BDF8]">
                {rule.code === "BR-002" ? (
                  <Lock className="size-4" aria-hidden />
                ) : (
                  <ShieldCheck className="size-4" aria-hidden />
                )}
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#38BDF8]">
                    {rule.code}
                  </span>
                  <h3 className="text-sm font-semibold text-white">{rule.title}</h3>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">{rule.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
