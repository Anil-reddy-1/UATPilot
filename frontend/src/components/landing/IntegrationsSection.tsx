import { ArrowUpRight, Check, FileText, Layers, Mail, Settings2 } from "lucide-react";

function GeminiMark() {
  return (
    <svg className="size-6" viewBox="0 0 28 28" fill="none" aria-hidden>
      <path
        d="M14 2C14 8.627 19.373 14 26 14C19.373 14 14 19.373 14 26C14 19.373 8.627 14 2 14C8.627 14 14 8.627 14 2Z"
        fill="url(#gemini-grad)"
      />
      <defs>
        <linearGradient id="gemini-grad" x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1E6B47" />
          <stop offset="1" stopColor="#4E9F76" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function JiraMark() {
  return (
    <svg className="size-6" viewBox="0 0 28 28" fill="none" aria-hidden>
      <path
        d="M23.5 13.3L14.7 4.5L14 3.8L7.4 10.4L4.5 13.3C4.1 13.7 4.1 14.3 4.5 14.7L10.5 20.7L14 24.2L20.6 17.6L20.7 17.5L23.5 14.7C23.9 14.3 23.9 13.7 23.5 13.3ZM14 17.1L10.9 14L14 10.9L17.1 14L14 17.1Z"
        fill="#2684FF"
      />
      <path
        d="M14 10.9C12.3 9.2 12.3 6.5 14 4.8L7.4 11.4L10.9 14.9L14 10.9Z"
        fill="#0052CC"
      />
      <path
        d="M17.1 14L14 17.1C15.7 18.8 15.7 21.5 14 23.2L20.6 16.6L17.1 14Z"
        fill="#0052CC"
      />
    </svg>
  );
}

function RedisMark() {
  return (
    <svg className="size-6" viewBox="0 0 28 28" fill="none" aria-hidden>
      <path d="M14 4L24 8.5L14 13L4 8.5L14 4Z" fill="#EF4444" />
      <path
        d="M4 13.5L14 18L24 13.5"
        stroke="#DC2626"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4 18.5L14 23L24 18.5"
        stroke="#B91C1C"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const INTEGRATIONS = [
  {
    name: "Google Gemini AI",
    role: "AI Checklist & Sign-Off Drafting",
    modelOrProtocol: "gemini-2.5-flash",
    description:
      "Converts uploaded BRDs into plain-business validation checklists linked to acceptance criteria, refines issue descriptions, and drafts executive sign-off summaries.",
    statusLabel: "API Key Configurable",
    highlights: [
      "Structured JSON test case generation",
      "Executive sign-off summary drafting",
      "Issue description enhancement",
    ],
    Logo: GeminiMark,
  },
  {
    name: "Jira",
    role: "Bi-Directional UAT Issue Tracking",
    modelOrProtocol: "Jira REST API + Signed Webhooks",
    description:
      "Creates Jira tickets directly from reported UAT issues with the uat-origin label so UAT defects stay separate from QA bugs, then syncs resolution updates back for retesting.",
    statusLabel: "Project & Webhook Configurable",
    highlights: [
      "Automatic uat-origin label separation",
      "Webhook signature verification + fallback sync",
      "Retesting workflow on Jira resolution",
    ],
    Logo: JiraMark,
  },
  {
    name: "Redis",
    role: "Scheduling, Caching & Queues",
    modelOrProtocol: "Redis 7 Sorted Sets & Cache",
    description:
      "Powers reminder scheduling queues, 24-hour/48-hour threshold monitoring, Gemini response caching for duplicate BRDs, session token caching, and email retry queues.",
    statusLabel: "Built-In Infrastructure",
    highlights: [
      "Deadline reminder scheduling queue",
      "Gemini response & session caching",
      "Graceful degradation & retry queue",
    ],
    Logo: RedisMark,
  },
];

export function IntegrationsSection() {
  return (
    <section id="integrations" className="bg-[#F5F8F6] py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1E6B47]">
              Ecosystem &amp; Infrastructure
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#0B1F16] sm:text-4xl">
              Connect Your Existing Workflow
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-[#42544B] sm:text-base">
            UATPilot connects Google Gemini AI, Jira, and Redis—alongside PostgreSQL, Firebase
            Authentication, and Brevo—to keep every release synchronized.
          </p>
        </div>

        {/* Architectural Hub Strip */}
        <div className="mt-12 rounded-2xl border border-[#DCE6DF] bg-white p-5 shadow-2xs sm:p-7">
          <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-12">
            <div className="rounded-xl border border-[#DCE6DF] bg-[#F5F8F6] p-4 lg:col-span-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64786E]">
                Inputs &amp; Identity
              </p>
              <div className="mt-2.5 flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-lg bg-white text-[#1E6B47] ring-1 ring-[#DCE6DF]">
                  <FileText className="size-4" aria-hidden />
                </span>
                <div>
                  <p className="text-xs font-semibold text-[#0B1F16]">BRDs &amp; Stakeholders</p>
                  <p className="text-[11px] text-[#42544B]">Firebase Auth · Cloudinary</p>
                </div>
              </div>
            </div>

            <div className="hidden items-center justify-center lg:col-span-1 lg:flex">
              <div className="h-0.5 w-full overflow-hidden rounded-full bg-[#DCE6DF]">
                <div className="animate-uat-pulse-travel h-full w-1/2 rounded-full bg-[#1E6B47]" />
              </div>
            </div>

            <div className="rounded-xl bg-[#0B1F16] p-4 text-white lg:col-span-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-md bg-[#1E6B47]">
                    <Check className="size-4 text-[#86EFAC]" strokeWidth={3} aria-hidden />
                  </span>
                  <span className="text-sm font-semibold">UATPilot Core Engine</span>
                </div>
                <span className="rounded-full bg-[#1E6B47]/40 px-2 py-0.5 text-[10px] font-semibold text-[#86EFAC]">
                  BR-001 / BR-002
                </span>
              </div>
              <p className="mt-2 text-xs text-[#B7CEC0]">
                PostgreSQL 15 audit store · Redis 7 queues · Express API
              </p>
            </div>

            <div className="hidden items-center justify-center lg:col-span-1 lg:flex">
              <div className="h-0.5 w-full overflow-hidden rounded-full bg-[#DCE6DF]">
                <div className="animate-uat-pulse-travel h-full w-1/2 rounded-full bg-[#4E9F76]" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 lg:col-span-3">
              <div className="flex flex-col items-center rounded-xl border border-[#DCE6DF] bg-[#F5F8F6] p-3 text-center">
                <GeminiMark />
                <span className="mt-1.5 text-[11px] font-semibold text-[#0B1F16]">Gemini AI</span>
              </div>
              <div className="flex flex-col items-center rounded-xl border border-[#DCE6DF] bg-[#F5F8F6] p-3 text-center">
                <JiraMark />
                <span className="mt-1.5 text-[11px] font-semibold text-[#0B1F16]">Jira Sync</span>
              </div>
              <div className="flex flex-col items-center rounded-xl border border-[#DCE6DF] bg-[#F5F8F6] p-3 text-center">
                <Mail className="size-6 text-[#1E6B47]" aria-hidden />
                <span className="mt-1.5 text-[11px] font-semibold text-[#0B1F16]">Brevo Email</span>
              </div>
            </div>
          </div>
        </div>

        {/* 3 Integration Cards */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {INTEGRATIONS.map((item) => {
            const Logo = item.Logo;
            return (
              <div
                key={item.name}
                className="flex flex-col justify-between rounded-2xl border border-[#DCE6DF] bg-white p-7 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#1E6B47]/40 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex size-12 items-center justify-center rounded-xl border border-[#DCE6DF] bg-[#F5F8F6]">
                      <Logo />
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE6DF] bg-[#F5F8F6] px-3 py-1 text-[11px] font-medium text-[#42544B]">
                      <Settings2 className="size-3 text-[#1E6B47]" aria-hidden />
                      {item.statusLabel}
                    </span>
                  </div>

                  <h3 className="mt-6 text-lg font-semibold tracking-tight text-[#0B1F16]">
                    {item.name}
                  </h3>
                  <p className="mt-1 text-xs font-medium text-[#64786E]">
                    {item.role} · {item.modelOrProtocol}
                  </p>
                  <p className="mt-3.5 text-sm leading-relaxed text-[#42544B]">
                    {item.description}
                  </p>

                  <ul className="mt-5 space-y-2 border-t border-[#EEF5F0] pt-4">
                    {item.highlights.map((bullet) => (
                      <li
                        key={bullet}
                        className="flex items-center gap-2 text-xs font-medium text-[#0B1F16]"
                      >
                        <span className="size-1.5 shrink-0 rounded-full bg-[#1E6B47]" aria-hidden />
                        {bullet}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-[#EEF5F0] pt-4 text-xs text-[#64786E]">
                  <span className="inline-flex items-center gap-1.5">
                    <Layers className="size-3.5 text-[#64786E]" aria-hidden />
                    Inspect health in Admin → Integrations
                  </span>
                  <ArrowUpRight className="size-3.5 text-[#64786E]" aria-hidden />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
