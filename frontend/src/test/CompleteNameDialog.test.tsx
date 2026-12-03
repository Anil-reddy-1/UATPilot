import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CompleteNameDialog } from "../components/CompleteNameDialog";
import { useAuth, type BackendProfile } from "../context/AuthContext";

vi.mock("../context/AuthContext", async () => {
  const actual = await vi.importActual("../context/AuthContext");
  return {
    ...actual,
    useAuth: vi.fn(),
  };
});

const makeProfile = (displayName: string | null): BackendProfile => ({
  id: "u1",
  firebaseUid: "fb-1",
  email: "alex@acme.test",
  displayName,
  role: "business_user",
  createdAt: "2026-01-15T10:00:00.000Z",
  updatedAt: "2026-01-15T10:00:00.000Z",
});

describe("CompleteNameDialog", () => {
  const mockUpdateMyProfile = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateMyProfile.mockResolvedValue(makeProfile("Alex Tester"));
  });

  it("prompts when displayName is null or a legacy placeholder", () => {
    for (const bad of [null, "User", "UATPilot User"]) {
      vi.mocked(useAuth).mockReturnValue({
        profile: makeProfile(bad),
        updateMyProfile: mockUpdateMyProfile,
      } as unknown as ReturnType<typeof useAuth>);

      const { unmount } = render(<CompleteNameDialog />);
      expect(screen.getByText("What should we call you?")).toBeInTheDocument();
      unmount();
    }
  });

  it("does not open when user already has a real name", () => {
    vi.mocked(useAuth).mockReturnValue({
      profile: makeProfile("Alex Tester"),
      updateMyProfile: mockUpdateMyProfile,
    } as unknown as ReturnType<typeof useAuth>);

    render(<CompleteNameDialog />);
    expect(screen.queryByText("What should we call you?")).not.toBeInTheDocument();
  });

  it("saves entered name and can be skipped for the session", async () => {
    const user = userEvent.setup();
    vi.mocked(useAuth).mockReturnValue({
      profile: makeProfile(null),
      updateMyProfile: mockUpdateMyProfile,
    } as unknown as ReturnType<typeof useAuth>);

    render(<CompleteNameDialog />);
    await user.type(screen.getByLabelText("Full name"), "  Alex Tester  ");
    await user.click(screen.getByRole("button", { name: "Save name" }));

    expect(mockUpdateMyProfile).toHaveBeenCalledWith("Alex Tester");

    await user.click(screen.getByRole("button", { name: "Skip for now" }));
    expect(screen.queryByText("What should we call you?")).not.toBeInTheDocument();
  });
});

