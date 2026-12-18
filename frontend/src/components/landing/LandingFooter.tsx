import { useState } from "react";
import { Link } from "react-router-dom";
import { UatPilotLogo } from "./LandingNavbar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function LandingFooter() {
  const [legalModal, setLegalModal] = useState<"privacy" | "terms" | null>(null);

  return (
    <footer className="bg-[#0B1F16] text-[#B7CEC0]">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Column 1: Brand */}
          <div className="space-y-4">
            <Link to="/" className="inline-block">
              <UatPilotLogo dark />
            </Link>
            <p className="text-sm leading-relaxed text-[#95B3A2]">
              AI-Powered UAT Coordination and Sign-Off Assistant helping teams turn BRDs into
              traceable checklists, track Jira issues, and complete auditable sign-offs.
            </p>
          </div>

          {/* Column 2: Product */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">Product</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/features" className="transition-colors hover:text-white">
                  Features
                </Link>
              </li>
              <li>
                <Link to="/roles" className="transition-colors hover:text-white">
                  Roles
                </Link>
              </li>
              <li>
                <Link to="/how-it-works" className="transition-colors hover:text-white">
                  How It Works
                </Link>
              </li>
              <li>
                <Link to="/integrations" className="transition-colors hover:text-white">
                  Integrations
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Company */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">Company</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/about" className="transition-colors hover:text-white">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/contact" className="transition-colors hover:text-white">
                  Contact
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Account */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">Account</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/login" className="transition-colors hover:text-white">
                  Sign In
                </Link>
              </li>
              <li>
                <Link
                  to="/signup"
                  className="font-medium text-[#86EFAC] transition-colors hover:text-[#BBF7D0]"
                >
                  Get Started
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Legal Row */}
        <div className="mt-14 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-8 text-xs text-[#95B3A2] sm:flex-row">
          <p>© 2026 UATPilot. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setLegalModal("privacy")}
              className="transition-colors hover:text-white cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setLegalModal("terms")}
              className="transition-colors hover:text-white cursor-pointer"
            >
              Terms and Conditions
            </button>
          </div>
        </div>
      </div>

      {/* Legal Dialog */}
      <Dialog open={legalModal !== null} onOpenChange={(open) => !open && setLegalModal(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {legalModal === "privacy" ? "Privacy Policy" : "Terms and Conditions"}
            </DialogTitle>
            <DialogDescription>
              UATPilot — AI-Powered UAT Coordination and Sign-Off Assistant
            </DialogDescription>
          </DialogHeader>
          {legalModal === "privacy" ? (
            <div className="space-y-3 text-sm leading-relaxed text-[#42544B]">
              <p>
                UATPilot stores user account details (display name, email, and role), uploaded BRD
                documents, UAT checklist progress, issue records, and audit logs strictly to support
                User Acceptance Testing coordination and sign-off traceability.
              </p>
              <p>
                Authentication is managed via Firebase Authentication, and notifications are
                delivered only to authorized project stakeholders.
              </p>
            </div>
          ) : (
            <div className="space-y-3 text-sm leading-relaxed text-[#42544B]">
              <p>
                UATPilot assists teams in generating checklists and summarizing UAT outcomes. All
                final release sign-off decisions remain the sole responsibility of authorized
                Business Owners (BR-002 human approval gate).
              </p>
              <p>
                Access to projects, checklists, issues, and administrative controls is governed by
                role-based permissions and recorded in the system audit trail.
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </footer>
  );
}
