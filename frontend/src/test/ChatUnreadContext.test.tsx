import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChatUnreadProvider, useChatUnread, badgeLabel } from "../context/ChatUnreadContext";
import { api } from "../utils/api";

vi.mock("../utils/api", () => ({
  api: {
    getChatUnread: vi.fn(),
    getNotifications: vi.fn(),
  },
}));

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ profile: { id: "me", role: "business_user" } }),
}));

function Probe() {
  const ctx = useChatUnread();
  return (
    <>
      <p>
        chat {ctx.totalChatUnread} / p1 {ctx.unreadByProject.p1 ?? 0} / notes {ctx.notificationsUnread}
      </p>
      <button onClick={() => ctx.clearProject("p1")}>clear p1</button>
      <button onClick={() => ctx.refresh()}>refresh</button>
    </>
  );
}

describe("ChatUnreadProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getChatUnread).mockResolvedValue({
      success: true,
      data: [{ projectId: "p1", unread: 3 }, { projectId: "p2", unread: 2 }],
    });
    vi.mocked(api.getNotifications).mockResolvedValue({ success: true, data: { notifications: [], unreadCount: 4 } });
  });

  it("loads per-project chat counts and the notification count", async () => {
    render(<ChatUnreadProvider><Probe /></ChatUnreadProvider>);
    expect(await screen.findByText("chat 5 / p1 3 / notes 4")).toBeInTheDocument();
  });

  it("clears one project locally", async () => {
    const user = userEvent.setup();
    render(<ChatUnreadProvider><Probe /></ChatUnreadProvider>);
    await screen.findByText("chat 5 / p1 3 / notes 4");
    await user.click(screen.getByRole("button", { name: "clear p1" }));
    expect(screen.getByText("chat 2 / p1 0 / notes 4")).toBeInTheDocument();
  });

  it("keeps the other count when one request fails", async () => {
    vi.mocked(api.getChatUnread).mockRejectedValue(new Error("down"));
    render(<ChatUnreadProvider><Probe /></ChatUnreadProvider>);
    await waitFor(() => expect(screen.getByText("chat 0 / p1 0 / notes 4")).toBeInTheDocument());
  });

  it("is a harmless no-op outside the provider", async () => {
    const user = userEvent.setup();
    render(<Probe />);
    await user.click(screen.getByRole("button", { name: "refresh" }));
    await user.click(screen.getByRole("button", { name: "clear p1" }));
    expect(screen.getByText("chat 0 / p1 0 / notes 0")).toBeInTheDocument();
    expect(api.getChatUnread).not.toHaveBeenCalled();
  });
});

describe("badgeLabel", () => {
  it("caps at 99+", () => {
    expect(badgeLabel(7)).toBe("7");
    expect(badgeLabel(99)).toBe("99");
    expect(badgeLabel(100)).toBe("99+");
  });
});
