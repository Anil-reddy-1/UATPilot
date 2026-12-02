import { describe, it, expect, vi, beforeEach } from "vitest";
import { render as rtlRender, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { ProjectMembersPanel } from "../components/ProjectMembersPanel";
import { api } from "../utils/api";

// The panel links each member to the email composer, so it needs a router and the signed-in user.
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ profile: { id: "me" } }) }));
const render = (ui: React.ReactElement) => rtlRender(<MemoryRouter>{ui}</MemoryRouter>);

vi.mock("../utils/api", () => ({
  api: {
    getProjectMembers: vi.fn(),
    removeProjectMember: vi.fn(),
    addProjectMembers: vi.fn(),
    getUsers: vi.fn(),
  },
}));

const members = [
  { id: "u1", email: "tess@acme.test", displayName: "Tess Tester", role: "business_user", addedAt: "2026-11-01" },
  { id: "u2", email: "olive@acme.test", displayName: "Olive Owner", role: "business_owner", addedAt: "2026-11-02" },
];

describe("ProjectMembersPanel", () => {
  beforeEach(() => {
    vi.mocked(api.getProjectMembers).mockResolvedValue({ success: true, data: members });
    vi.mocked(api.getUsers).mockResolvedValue({ success: true, data: [] });
    vi.mocked(api.removeProjectMember).mockResolvedValue({ success: true, data: { unassignedItemIds: ["i1", "i2"] } });
  });

  it("lists members with their role", async () => {
    render(<ProjectMembersPanel projectId="p1" canManage={false} />);
    expect(await screen.findByText("Tess Tester")).toBeInTheDocument();
    expect(screen.getByText("Olive Owner")).toBeInTheDocument();
    expect(screen.getByText("Tester")).toBeInTheDocument();
    expect(screen.getByText("Business owner")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Email Tess Tester" })).toHaveAttribute("href", "/messages?to=u1");
  });

  it("hides add and remove controls for people who can't manage the project", async () => {
    render(<ProjectMembersPanel projectId="p1" canManage={false} />);
    await screen.findByText("Tess Tester");
    expect(screen.queryByRole("button", { name: /remove/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add member/i })).not.toBeInTheDocument();
  });

  it("removes a member only after confirming, then reports unassigned items", async () => {
    const user = userEvent.setup();
    render(<ProjectMembersPanel projectId="p1" canManage />);
    await screen.findByText("Tess Tester");

    await user.click(screen.getByRole("button", { name: "Remove Tess Tester" }));
    expect(api.removeProjectMember).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Confirm removing Tess Tester" }));
    await waitFor(() => expect(api.removeProjectMember).toHaveBeenCalledWith("p1", "u1"));
    expect(await screen.findByText(/2 open items are now unassigned/i)).toBeInTheDocument();
  });
});
