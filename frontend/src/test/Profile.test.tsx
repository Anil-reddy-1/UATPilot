import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { sendPasswordResetEmail } from "firebase/auth";
import { Profile } from "../pages/Profile";
import { useAuth, type BackendProfile } from "../context/AuthContext";

vi.mock("../firebase", () => ({
  auth: { currentUser: null },
}));

vi.mock("firebase/auth", () => ({
  sendPasswordResetEmail: vi.fn(),
}));

vi.mock("../context/AuthContext", async () => {
  const actual = await vi.importActual("../context/AuthContext");
  return {
    ...actual,
    useAuth: vi.fn(),
  };
});

const baseProfile: BackendProfile = {
  id: "u1",
  firebaseUid: "fb-1",
  email: "tess@acme.test",
  displayName: "Tess Tester",
  role: "business_user",
  createdAt: "2026-01-15T10:00:00.000Z",
  updatedAt: "2026-01-15T10:00:00.000Z",
};

describe("Profile page", () => {
  const mockUpdateMyProfile = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateMyProfile.mockResolvedValue({ ...baseProfile, displayName: "Tess Updated" });
    vi.mocked(sendPasswordResetEmail).mockResolvedValue(undefined);
    vi.mocked(useAuth).mockReturnValue({
      profile: baseProfile,
      firebaseUser: { providerData: [{ providerId: "password" }] },
      updateMyProfile: mockUpdateMyProfile,
    } as unknown as ReturnType<typeof useAuth>);
  });

  it("shows profile details and disables Save until name is modified", () => {
    render(<Profile />);

    expect(screen.getByLabelText("Full name")).toHaveValue("Tess Tester");
    expect(screen.getByLabelText("Email")).toBeDisabled();
    expect(screen.getByLabelText("Role")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("saves an updated display name and shows a confirmation notice", async () => {
    const user = userEvent.setup();
    render(<Profile />);

    const input = screen.getByLabelText("Full name");
    await user.clear(input);
    await user.type(input, "  Tess Updated  ");

    const saveBtn = screen.getByRole("button", { name: "Save changes" });
    expect(saveBtn).toBeEnabled();
    await user.click(saveBtn);

    expect(mockUpdateMyProfile).toHaveBeenCalledWith("Tess Updated");
    expect(await screen.findByText("Your profile has been updated.")).toBeInTheDocument();
  });

  it("shows an error notice if updating profile fails", async () => {
    mockUpdateMyProfile.mockRejectedValue(new Error("Name must be at least 2 characters"));
    const user = userEvent.setup();
    render(<Profile />);

    const input = screen.getByLabelText("Full name");
    await user.clear(input);
    await user.type(input, "Tess Two");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Name must be at least 2 characters")).toBeInTheDocument();
  });

  it("sends a password reset email when requested", async () => {
    const user = userEvent.setup();
    render(<Profile />);

    await user.click(screen.getByRole("button", { name: "Send password reset email" }));

    expect(sendPasswordResetEmail).toHaveBeenCalledWith(expect.anything(), "tess@acme.test");
    expect(await screen.findByText("Password reset email sent to tess@acme.test.")).toBeInTheDocument();
  });
});

