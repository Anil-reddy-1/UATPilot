import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { PublicLayout } from "@/components/landing/PublicLayout";
import { LandingPage } from "@/pages/LandingPage";
import {
  AboutPage,
  ContactPage,
  FeaturesPage,
  HowItWorksPage,
  IntegrationsPage,
  RolesPage,
} from "@/pages/PublicPages";

function renderRoute(initialEntry = "/") {
  window.scrollTo = vi.fn();
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/features" element={<FeaturesPage />} />
          <Route path="/roles" element={<RolesPage />} />
          <Route path="/how-it-works" element={<HowItWorksPage />} />
          <Route path="/integrations" element={<IntegrationsPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe("LandingPage & Public Multi-Page Navigation", () => {
  it("renders hero heading, tagline, editorial photos, and primary auth links", () => {
    renderRoute("/");

    expect(
      screen.getByRole("heading", {
        name: /Transform UAT Management with AI-Powered Intelligence/i,
      })
    ).toBeInTheDocument();

    expect(
      screen.getAllByText(/AI-Powered UAT Coordination and Sign-Off Assistant/i).length
    ).toBeGreaterThanOrEqual(1);

    expect(
      screen.getByAltText(/Business analysts and testers reviewing UAT notes together/i)
    ).toBeInTheDocument();
    expect(
      screen.getByAltText(/Business Owner reviewing final UAT readiness/i)
    ).toBeInTheDocument();

    const signInLinks = screen.getAllByRole("link", { name: /^Sign In$/i });
    expect(signInLinks.length).toBeGreaterThanOrEqual(2);
    signInLinks.forEach((link) => expect(link).toHaveAttribute("href", "/login"));

    const getStartedLinks = screen.getAllByRole("link", { name: /Get Started/i });
    expect(getStartedLinks.length).toBeGreaterThanOrEqual(2);
    getStartedLinks.forEach((link) => expect(link).toHaveAttribute("href", "/signup"));
  });

  it("opens split Features hover mega-menu and redirects across public pages", () => {
    renderRoute("/");

    const nav = screen.getByRole("navigation", { name: /Primary navigation/i });
    const featuresLink = within(nav).getByRole("link", { name: /^Features$/i });
    fireEvent.mouseEnter(featuresLink.parentElement!);

    expect(screen.getByText(/Releases\s*built to last/i)).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /AI Test Case Generation/i })).toBeInTheDocument();

    // Navigate to Features page
    fireEvent.click(screen.getByRole("menuitem", { name: /AI Test Case Generation/i }));
    expect(
      screen.getByRole("heading", { name: /Everything You Need to Simplify UAT/i })
    ).toBeInTheDocument();
    expect(screen.getByText("AI-Powered Test Case Generation")).toBeInTheDocument();
    expect(screen.getByText("Centralized UAT Dashboard")).toBeInTheDocument();

    // Navigate to Roles page via navbar
    fireEvent.click(within(nav).getByRole("link", { name: /^Roles$/i }));
    expect(
      screen.getByRole("heading", { name: /Four Roles\. One Source of Truth\./i })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Business Owner/i }));
    expect(screen.getByText(/Business Owner Decision Desk/i)).toBeInTheDocument();

    // Navigate to How It Works page via navbar
    fireEvent.click(within(nav).getByRole("link", { name: /^How It Works$/i }));
    expect(
      screen.getByRole("heading", { name: /From Requirements to Final Sign-Off/i })
    ).toBeInTheDocument();
    expect(screen.getByText("Create Your Project")).toBeInTheDocument();
    expect(screen.getByText("Complete Sign-Off")).toBeInTheDocument();

    // Navigate to Integrations page via navbar
    fireEvent.click(within(nav).getByRole("link", { name: /^Integrations$/i }));
    expect(
      screen.getByRole("heading", { name: /Connect Your Existing Workflow/i })
    ).toBeInTheDocument();
    expect(screen.getByText("Google Gemini AI")).toBeInTheDocument();
    expect(screen.getByText("Jira")).toBeInTheDocument();
    expect(screen.getByText("Redis")).toBeInTheDocument();
  });

  it("renders developer credits on /about and footer copyright + legal dialog", () => {
    renderRoute("/about");

    expect(
      screen.getByRole("heading", { name: /Meet the Developers Behind UATPilot/i })
    ).toBeInTheDocument();
    expect(
      screen.getByText("Developed by A. Harshavardhan, Anill, A.Rahul, G.Sriya")
    ).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "A. Harshavardhan" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Anill" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "A.Rahul" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "G.Sriya" })).toBeInTheDocument();

    expect(screen.getByText("© 2026 UATPilot. All rights reserved.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Privacy Policy/i }));
    expect(screen.getByRole("dialog")).toHaveTextContent(/Firebase Authentication/i);
  });

  it("supports interactive hero stages, product preview tabs, and mobile menu", () => {
    renderRoute("/");

    fireEvent.click(screen.getByRole("tab", { name: /BRD → Checklist/i }));
    expect(screen.getByText(/Customer_Login_Password_Reset_BRD\.pdf/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Owner Sign-Off/i }));
    expect(screen.getByText(/Release Readiness & Human Approval Gate/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Projects" }));
    expect(screen.getByText("Policy Billing & Auto-Pay Portal")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Sign-Off Gate" }));
    expect(screen.getByText(/Business Owner Decision Required/i)).toBeInTheDocument();

    const menuBtn = screen.getByRole("button", { name: /Open navigation menu/i });
    fireEvent.click(menuBtn);
    expect(screen.getByRole("button", { name: /Close navigation menu/i })).toBeInTheDocument();
  });

  it("validates contact form fields on /contact and displays honest validation feedback", () => {
    renderRoute("/contact");

    fireEvent.click(screen.getByRole("button", { name: /Send Message/i }));
    expect(screen.getByText(/Please enter your name/i)).toBeInTheDocument();
    expect(screen.getByText(/Please enter a valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/Please enter a subject/i)).toBeInTheDocument();
    expect(screen.getByText(/Please enter a message/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Name$/i), { target: { value: "Harsha" } });
    fireEvent.change(screen.getByLabelText(/^Email$/i), { target: { value: "harsha@example.com" } });
    fireEvent.change(screen.getByLabelText(/^Subject$/i), { target: { value: "UAT Demo Question" } });
    fireEvent.change(screen.getByLabelText(/^Message$/i), {
      target: { value: "We would like to learn about UAT checklist workflows." },
    });

    fireEvent.click(screen.getByRole("button", { name: /Send Message/i }));
    expect(screen.getByRole("status")).toHaveTextContent(
      /Thank you, Harsha! Your inquiry has been received\./i
    );
  });
});
