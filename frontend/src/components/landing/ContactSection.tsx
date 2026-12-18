import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, Info, Mail, Send } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface FormErrors {
  name?: string;
  email?: string;
  subject?: string;
  message?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ContactSection() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [submittedPreview, setSubmittedPreview] = useState<{
    name: string;
    email: string;
    subject: string;
  } | null>(null);

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    if (!name.trim() || name.trim().length < 2) {
      next.name = "Please enter your name (at least 2 characters).";
    }
    if (!email.trim() || !EMAIL_PATTERN.test(email.trim())) {
      next.email = "Please enter a valid email address.";
    }
    if (!subject.trim() || subject.trim().length < 3) {
      next.subject = "Please enter a subject (at least 3 characters).";
    }
    if (!message.trim() || message.trim().length < 10) {
      next.message = "Please enter a message (at least 10 characters).";
    }
    return next;
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSubmittedPreview({
      name: name.trim(),
      email: email.trim(),
      subject: subject.trim(),
    });
    setName("");
    setEmail("");
    setSubject("");
    setMessage("");
  };

  return (
    <section id="contact" className="bg-[#F5F8FC] py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1D4ED8]">
              Contact &amp; Onboarding
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#07152E] sm:text-4xl">
              Let&apos;s Make UAT Smarter
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600">
              Have questions about UATPilot or ready to streamline your next release? Start right
              away or reach out with your workflow questions.
            </p>

            {/* Quick Launch Callout Card */}
            <div className="relative mt-7 overflow-hidden rounded-2xl bg-[#07152E] p-6 text-white shadow-sm">
              <img
                src="/images/blue-gradient.jpg"
                alt=""
                aria-hidden
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-50"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#07152E]/90 via-[#07152E]/65 to-transparent"
              />
              <div className="relative z-10">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#38BDF8]">
                  Ready to Start Testing?
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[#E0F2FE]">
                  Create an account to upload your first BRD, generate business-readable
                  checklists, and coordinate sign-off in minutes.
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link
                    to="/signup"
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-white px-5 text-xs font-semibold text-[#07152E] transition-colors hover:bg-[#EDF3FB]"
                  >
                    Get Started
                    <ArrowRight className="size-3.5 text-[#1D4ED8]" aria-hidden />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex h-10 items-center justify-center rounded-full border border-white/25 px-5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                  >
                    Sign In
                  </Link>
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              <div className="flex items-start gap-3 rounded-xl border border-[#D8E2F0] bg-white p-4">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#D8E2F0] bg-[#F5F8FC] text-[#1D4ED8]">
                  <Mail className="size-4" aria-hidden />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-[#07152E]">
                    Platform Inquiries &amp; Onboarding
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Share your team&apos;s UAT workflow questions, BRD checklist needs, or Jira
                    integration setup questions.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-[#D8E2F0] bg-white p-4">
                <Info className="mt-0.5 size-4 shrink-0 text-slate-500" aria-hidden />
                <p className="text-xs leading-relaxed text-slate-600">
                  This contact form validates your inquiry on the frontend and is ready to connect
                  to a public contact delivery endpoint when deployed in production.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-[#D8E2F0] bg-white p-6 shadow-xs sm:p-8">
              {submittedPreview && (
                <div
                  role="status"
                  className="mb-6 flex items-start gap-3 rounded-xl border border-sky-200 bg-[#EDF3FB] p-4 text-[#07152E]"
                >
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-[#1D4ED8]" aria-hidden />
                  <div className="text-sm">
                    <p className="font-semibold">
                      Inquiry validated for {submittedPreview.name}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      Subject &ldquo;{submittedPreview.subject}&rdquo; ({submittedPreview.email})
                      passed validation. Because no public contact backend endpoint is currently
                      configured on this server, this message was not transmitted externally.
                    </p>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="contact-name">Name</Label>
                    <Input
                      id="contact-name"
                      type="text"
                      placeholder="Your full name"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                      }}
                      aria-invalid={Boolean(errors.name)}
                      aria-describedby={errors.name ? "contact-name-error" : undefined}
                    />
                    {errors.name && (
                      <p id="contact-name-error" className="text-xs font-medium text-rose-600">
                        {errors.name}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="contact-email">Email</Label>
                    <Input
                      id="contact-email"
                      type="email"
                      placeholder="you@company.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                      }}
                      aria-invalid={Boolean(errors.email)}
                      aria-describedby={errors.email ? "contact-email-error" : undefined}
                    />
                    {errors.email && (
                      <p id="contact-email-error" className="text-xs font-medium text-rose-600">
                        {errors.email}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="contact-subject">Subject</Label>
                  <Input
                    id="contact-subject"
                    type="text"
                    placeholder="How can we help with your UAT process?"
                    value={subject}
                    onChange={(e) => {
                      setSubject(e.target.value);
                      if (errors.subject) setErrors((prev) => ({ ...prev, subject: undefined }));
                    }}
                    aria-invalid={Boolean(errors.subject)}
                    aria-describedby={errors.subject ? "contact-subject-error" : undefined}
                  />
                  {errors.subject && (
                    <p id="contact-subject-error" className="text-xs font-medium text-rose-600">
                      {errors.subject}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="contact-message">Message</Label>
                  <textarea
                    id="contact-message"
                    rows={4}
                    placeholder="Tell us about your release workflow, team roles, or questions..."
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (errors.message) setErrors((prev) => ({ ...prev, message: undefined }));
                    }}
                    aria-invalid={Boolean(errors.message)}
                    aria-describedby={errors.message ? "contact-message-error" : undefined}
                    className="flex w-full rounded-md border border-input bg-card px-3 py-2 text-sm shadow-xs transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20"
                  />
                  {errors.message && (
                    <p id="contact-message-error" className="text-xs font-medium text-rose-600">
                      {errors.message}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#07152E] px-7 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0F2A56] sm:w-auto cursor-pointer"
                >
                  <Send className="size-4 text-[#38BDF8]" aria-hidden />
                  Send Message
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
