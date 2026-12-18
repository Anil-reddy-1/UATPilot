import {
  BadgeCheck,
  FileUp,
  FolderPlus,
  GitPullRequest,
  PlayCircle,
  Sparkles,
} from "lucide-react";

const STEPS = [
  {
    number: "01",
    title: "Create Your Project",
    owner: "PM / BA",
    description: "Set up a UAT project and invite relevant stakeholders.",
    icon: FolderPlus,
  },
  {
    number: "02",
    title: "Add Requirements",
    owner: "PM / BA",
    description: "Upload or organize business requirements.",
    icon: FileUp,
  },
  {
    number: "03",
    title: "Generate Test Cases",
    owner: "Gemini AI + PM",
    description: "Use AI assistance to create testing scenarios.",
    icon: Sparkles,
  },
  {
    number: "04",
    title: "Execute and Track",
    owner: "Business User",
    description: "Monitor test execution and manage issues.",
    icon: PlayCircle,
  },
  {
    number: "05",
    title: "Resolve and Collaborate",
    owner: "Jira + Team",
    description: "Track defects and coordinate with Jira.",
    icon: GitPullRequest,
  },
  {
    number: "06",
    title: "Complete Sign-Off",
    owner: "Business Owner",
    description: "Review testing progress and manage final approvals.",
    icon: BadgeCheck,
  },
];

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1E6B47]">
              Structured Workflow
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#0B1F16] sm:text-4xl">
              From Requirements to Final Sign-Off
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-[#42544B] sm:text-base">
            Six clear stages guide teams from BRD upload to an auditable Business Owner decision.
          </p>
        </div>

        <div className="relative mt-14 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.number}
                className="group relative flex flex-col justify-between rounded-2xl border border-[#DCE6DF] bg-[#F5F8F6] p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#1E6B47]/40 hover:bg-white hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex size-10 items-center justify-center rounded-xl border border-[#DCE6DF] bg-white text-[#0B1F16] shadow-2xs transition-colors group-hover:border-[#C7DFCE] group-hover:text-[#1E6B47]">
                        <Icon className="size-4.5" aria-hidden />
                      </span>
                      <span className="font-mono text-xs font-semibold text-[#1E6B47]">
                        Step {step.number}
                      </span>
                    </div>
                    <span className="rounded-full border border-[#DCE6DF] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#42544B]">
                      {step.owner}
                    </span>
                  </div>

                  <h3 className="mt-5 text-base font-semibold tracking-tight text-[#0B1F16]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#42544B]">
                    {step.description}
                  </p>
                </div>

                <div className="mt-6 h-1 w-full overflow-hidden rounded-full bg-[#DCE6DF]">
                  <div
                    className="h-full rounded-full bg-[#0B1F16] transition-all duration-300 group-hover:bg-[#1E6B47]"
                    style={{ width: `${(Number(step.number) / 6) * 100}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
