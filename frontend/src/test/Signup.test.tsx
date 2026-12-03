import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { Signup } from "../pages/Signup";
import { useAuth } from "../context/AuthContext";

const mockNavigate = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock("../firebase", () => ({
  auth: {},
  googleProvider: {},
}));

vi.mock("firebase/auth", () => ({
  signInWithPopup: vi.fn(),
}));

vi.mock("../context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

describe("Signup page", () => {
  const mockSignUp = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockSignUp.mockResolvedValue(undefined);
    vi.mocked(useAuth).mockReturnValue({
      signUp: mockSignUp,
    } as unknown as ReturnType<typeof useAuth>);
  });

  const renderSignup = () =>
    render(
      <MemoryRouter>
        <Signup />
      </MemoryRouter>
    );

  it("asks the user for their full name and passes it on signup", async () => {
    const user = userEvent.setup();
    renderSignup();

    await user.type(screen.getByLabelText("Full name"), "  Jane Doe  ");
    await user.type(screen.getByLabelText("Email"), "jane@acme.test");
    await user.type(screen.getByLabelText("Password"), "secret123");
    await user.type(screen.getByLabelText("Confirm password"), "secret123");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(mockSignUp).toHaveBeenCalledWith("Jane Doe", "jane@acme.test", "secret123");
    expect(mockNavigate).toHaveBeenCalledWith("/");
  });

  it("rejects whitespace or too-short names before calling signUp", async () => {
    const user = userEvent.setup();
    renderSignup();

    await user.type(screen.getByLabelText("Full name"), " A ");
    await user.type(screen.getByLabelText("Email"), "jane@acme.test");
    await user.type(screen.getByLabelText("Password"), "secret123");
    await user.type(screen.getByLabelText("Confirm password"), "secret123");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByText("Please enter your name (at least 2 characters).")).toBeInTheDocument();
    expect(mockSignUp).not.toHaveBeenCalled();
  });
});

