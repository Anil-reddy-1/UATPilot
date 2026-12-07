import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LandingPage } from "../pages/LandingPage";
import { ROLE_THEMES, ROLE_ORDER } from "../lib/roleTheme";
import * as AuthContext from "../context/AuthContext";

vi.mock("../context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

describe("Role Themes & LandingPage", () => {
  const mockUseAuth = vi.mocked(AuthContext.useAuth);

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      firebaseUser: null,
      profile: null,
      loading: false,
      error: null,
      user: null,
      role: null,
      signIn: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
      refreshProfile: vi.fn(),
      updateMyProfile: vi.fn(),
    });
  });

  it("defines distinct interrelated hex colors for all 4 roles", () => {
    const hexes = new Set(ROLE_ORDER.map((role) => ROLE_THEMES[role].hex));
    expect(hexes.size).toBe(4);
  });

  it("renders hero and switches interactive role window tabs", () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(
      screen.getByText(/where business clarity turns into release sign-off/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /business user/i }));
    expect(screen.getByText(/Priya Nair — Assigned UAT Tasks/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /business owner/i }));
    expect(screen.getByText(/Ananya Kapoor — Release Readiness/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /admin/i }));
    expect(screen.getByText(/Vikram Rao — System Control/i)).toBeInTheDocument();
  });

  it("toggles BR-001 gate simulator readiness", () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/BR-001 Gate Blocked/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Jira uat-origin Issues/i }));
    expect(screen.getByText(/BR-001 Gate Open/i)).toBeInTheDocument();
  });
});
