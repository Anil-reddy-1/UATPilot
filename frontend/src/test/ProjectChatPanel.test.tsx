import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectChatPanel } from "../components/ProjectChatPanel";
import { api } from "../utils/api";

vi.mock("../utils/api", () => ({
  api: {
    getProjectMessages: vi.fn(),
    postProjectMessage: vi.fn(),
    deleteProjectMessage: vi.fn(),
    markProjectChatRead: vi.fn(),
  },
}));

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ profile: { id: "me", role: "business_user" } }),
}));

const now = new Date().toISOString();
const me = { id: "me", displayName: "Tess Tester", email: "tess@acme.test", role: "business_user" };
const pm = { id: "pm", displayName: "Pat PM", email: "pat@acme.test", role: "pm_ba" };
const messages = [
  { id: "m1", projectId: "p1", body: "Release R2 is ready for UAT", deleted: false, author: pm, createdAt: now, updatedAt: now },
  { id: "m2", projectId: "p1", body: "On it", deleted: false, author: me, createdAt: now, updatedAt: now },
];

describe("ProjectChatPanel", () => {
  beforeEach(() => {
    vi.mocked(api.getProjectMessages).mockResolvedValue({ success: true, data: { messages, serverTime: now, hasMore: false } });
    vi.mocked(api.markProjectChatRead).mockResolvedValue({ success: true, data: { projectId: "p1", unread: 0 } });
  });

  it("marks the chat read once it has loaded", async () => {
    render(<ProjectChatPanel projectId="p1" pmId="pm" canManage={false} />);
    await screen.findByText("On it");
    await waitFor(() => expect(api.markProjectChatRead).toHaveBeenCalledWith("p1"));
  });

  it("shows the thread with author names and the PM label", async () => {
    render(<ProjectChatPanel projectId="p1" pmId="pm" canManage={false} />);
    expect(await screen.findByText("Release R2 is ready for UAT")).toBeInTheDocument();
    expect(screen.getByText("Pat PM")).toBeInTheDocument();
    expect(screen.getByText("PM")).toBeInTheDocument();
    expect(screen.getByText("You")).toBeInTheDocument();
  });

  it("sends with Enter and clears the box", async () => {
    const user = userEvent.setup();
    vi.mocked(api.postProjectMessage).mockResolvedValue({
      success: true,
      data: { id: "m3", projectId: "p1", body: "Found a bug", deleted: false, author: me, createdAt: now, updatedAt: now },
    });
    render(<ProjectChatPanel projectId="p1" pmId="pm" canManage={false} />);
    const box = await screen.findByRole("textbox", { name: "Message" });
    await user.type(box, "  Found a bug {Enter}");
    expect(api.postProjectMessage).toHaveBeenCalledWith("p1", "Found a bug");
    expect(await screen.findByText("Found a bug")).toBeInTheDocument();
    expect(box).toHaveValue("");
  });

  it("only offers delete on your own messages unless you manage the project", async () => {
    const { unmount } = render(<ProjectChatPanel projectId="p1" pmId="pm" canManage={false} />);
    await screen.findByText("On it");
    expect(screen.getAllByRole("button", { name: /delete message/i })).toHaveLength(1);
    unmount();

    render(<ProjectChatPanel projectId="p1" pmId="pm" canManage />);
    await screen.findByText("On it");
    expect(screen.getAllByRole("button", { name: /delete message/i })).toHaveLength(2);
  });

  it("deletes after confirming", async () => {
    const user = userEvent.setup();
    vi.mocked(api.deleteProjectMessage).mockResolvedValue({ success: true, data: { ...messages[1], deleted: true, body: null } });
    render(<ProjectChatPanel projectId="p1" pmId="pm" canManage={false} />);
    await user.click(await screen.findByRole("button", { name: /delete message from you/i }));
    expect(api.deleteProjectMessage).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(api.deleteProjectMessage).toHaveBeenCalledWith("p1", "m2");
    await waitFor(() => expect(screen.queryByText("On it")).not.toBeInTheDocument());
  });

  it("keeps the draft and shows an error when sending fails", async () => {
    const user = userEvent.setup();
    vi.mocked(api.postProjectMessage).mockRejectedValue(new Error("Too many chat message requests."));
    render(<ProjectChatPanel projectId="p1" pmId="pm" canManage={false} />);
    const box = await screen.findByRole("textbox", { name: "Message" });
    await user.type(box, "hello{Enter}");
    expect(await screen.findByText("Too many chat message requests.")).toBeInTheDocument();
    expect(box).toHaveValue("hello");
  });
});
