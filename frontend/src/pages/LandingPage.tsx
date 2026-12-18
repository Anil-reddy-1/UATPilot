import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { HeroSection } from "@/components/landing/HeroSection";
import { ProductPreviewSection } from "@/components/landing/ProductPreviewSection";
import { WhyChooseSection } from "@/components/landing/WhyChooseSection";

export function LandingPage() {
  return (
    <>
      <HeroSection />

      {/* Editorial Collaboration & Executive Sign-Off Spotlight */}
      <section className="bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1D4ED8]">
                Built for Real Teams
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#07152E] sm:text-4xl">
                Clarity for Business Users. Confidence for Owners.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-600">
                Instead of chasing spreadsheets and mixed QA tickets, UATPilot turns BRDs into
                plain-business checklists and guides every release through an auditable human
                sign-off gate.
              </p>

              <ul className="mt-6 space-y-2.5 text-sm text-[#07152E]">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#1D4ED8]" aria-hidden />
                  <span>Every checklist item links directly back to its source BRD clause.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#1D4ED8]" aria-hidden />
                  <span>Business-reported bugs sync to Jira under the uat-origin label.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#1D4ED8]" aria-hidden />
                  <span>Server-enforced BR-001 gate protects every Business Owner approval.</span>
                </li>
              </ul>

              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  to="/roles"
                  className="inline-flex h-10.5 items-center gap-2 rounded-full bg-[#07152E] px-6 text-xs font-semibold text-white transition-colors hover:bg-[#0F2A56]"
                >
                  Explore 4 Role Workspaces
                  <ArrowRight className="size-3.5 text-[#38BDF8]" aria-hidden />
                </Link>
                <Link
                  to="/how-it-works"
                  className="inline-flex h-10.5 items-center gap-2 rounded-full border border-[#D8E2F0] bg-[#F5F8FC] px-6 text-xs font-semibold text-[#07152E] transition-colors hover:bg-[#EDF3FB]"
                >
                  See 6-Step Workflow
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-7">
              <div className="group overflow-hidden rounded-2xl border border-[#D8E2F0] bg-[#F5F8FC]">
                <img
                  src="/images/team-collaboration.jpg"
                  alt="Business analysts and testers reviewing UAT notes together at a modern desk"
                  className="h-72 w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] sm:h-80"
                />
              </div>
              <div className="group overflow-hidden rounded-2xl border border-[#D8E2F0] bg-[#F5F8FC]">
                <img
                  src="/images/executive-review.jpg"
                  alt="Business Owner reviewing final UAT readiness before release approval"
                  className="h-72 w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03] sm:h-80"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <ProductPreviewSection />
      <WhyChooseSection />
    </>
  );
}
