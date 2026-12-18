import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { FeaturesSection } from "@/components/landing/FeaturesSection";
import { RolesSection } from "@/components/landing/RolesSection";
import { HowItWorksSection } from "@/components/landing/HowItWorksSection";
import { IntegrationsSection } from "@/components/landing/IntegrationsSection";
import { ProductPreviewSection } from "@/components/landing/ProductPreviewSection";
import { WhyChooseSection } from "@/components/landing/WhyChooseSection";
import { AboutSection } from "@/components/landing/AboutSection";
import { ContactSection } from "@/components/landing/ContactSection";

function PageBanner({
  eyebrow,
  title,
  description,
  ctaLabel,
  ctaTo,
}: {
  eyebrow: string;
  title: string;
  description: string;
  ctaLabel?: string;
  ctaTo?: string;
}) {
  return (
    <section className="relative -mt-[68px] overflow-hidden bg-[#0B1F16] pt-28 pb-16 text-white sm:pt-32 sm:pb-20">
      <img
        src="/images/emerald-ribbon.jpg"
        alt=""
        aria-hidden
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55 select-none"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B1F16]/92 via-[#0B1F16]/78 to-[#0B1F16]/60"
      />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#86EFAC]">
            {eyebrow}
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-white sm:text-5xl">
            {title}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#C6DCD0] sm:text-lg">
            {description}
          </p>
          {ctaLabel && ctaTo && (
            <div className="mt-7">
              <Link
                to={ctaTo}
                className="inline-flex h-10.5 items-center gap-2 rounded-full bg-white px-6 text-xs font-semibold text-[#0B1F16] transition-colors hover:bg-[#EAF4EE]"
              >
                {ctaLabel}
                <ArrowRight className="size-3.5 text-[#1E6B47]" aria-hidden />
              </Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function FeaturesPage() {
  return (
    <>
      <PageBanner
        eyebrow="Platform Capabilities"
        title="AI-Assisted UAT From BRD to Sign-Off"
        description="Explore all 8 core capabilities built into UATPilot—from Gemini 2.5 Flash checklist drafting to Jira uat-origin tracking and server-enforced sign-off."
        ctaLabel="Get Started"
        ctaTo="/signup"
      />
      <FeaturesSection />
      <ProductPreviewSection />
    </>
  );
}

export function RolesPage() {
  return (
    <>
      <PageBanner
        eyebrow="Role-Based Access"
        title="Workspaces Tailored to Every UAT Stakeholder"
        description="PM/BAs, Business Users, Business Owners, and Admins each receive dedicated views scoped by project membership and role permissions."
        ctaLabel="Explore Capabilities"
        ctaTo="/features"
      />
      <RolesSection />
      <WhyChooseSection />
    </>
  );
}

export function HowItWorksPage() {
  return (
    <>
      <PageBanner
        eyebrow="Structured UAT Lifecycle"
        title="Six Clear Stages From BRD Upload to Approval"
        description="Follow how requirements become plain-business validation tests, route issues cleanly through Jira, and conclude with an auditable human decision."
        ctaLabel="View Integrations"
        ctaTo="/integrations"
      />
      <HowItWorksSection />
      <WhyChooseSection />
    </>
  );
}

export function IntegrationsPage() {
  return (
    <>
      <PageBanner
        eyebrow="Connected Stack"
        title="Built to Fit Your Engineering & Delivery Tools"
        description="Connect Google Gemini AI, Jira REST API & signed webhooks, Redis queues, Brevo email notifications, Firebase Auth, and PostgreSQL."
        ctaLabel="Start Using UATPilot"
        ctaTo="/signup"
      />
      <IntegrationsSection />
    </>
  );
}

export function AboutPage() {
  return (
    <>
      <PageBanner
        eyebrow="About UATPilot"
        title="Modernizing User Acceptance Testing"
        description="Designed to remove manual spreadsheet chasing while keeping human judgment and requirement traceability at the center of every release."
      />
      <AboutSection />
      <WhyChooseSection />
    </>
  );
}

export function ContactPage() {
  return (
    <>
      <PageBanner
        eyebrow="Get in Touch"
        title="Questions About UATPilot?"
        description="Reach out with questions about BRD checklist workflows, Jira integration, or onboarding your testing team."
      />
      <ContactSection />
    </>
  );
}
