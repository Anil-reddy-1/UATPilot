import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { Notifications } from "../pages/business-user/Notifications";
import { api } from "../utils/api";

vi.mock("../utils/api", () => ({
  api: {
    getNotifications: vi.fn(),
    markNotificationRead: vi.fn(),
    markAllNotificationsRead: vi.fn(),
  },
}));

function Where() {
  const loc = useLocation();
  return <p>at {loc.pathname + loc.search}</p>;
}

describe("Notifications — chat", () => {
  it("opens the project chat from a chat notification", async () => {
    vi.mocked(api.getNotifications).mockResolvedValue({
      success: true,
      data: {
        unreadCount: 1,
        notifications: [
          { id: "n1", title: "New messages in Acme", message: "Pat: hi", type: "chat_message", isRead: false, createdAt: "2026-12-02T10:00:00Z", relatedEntityType: "project", relatedEntityId: "p1" },
          { id: "n2", title: "Issue resolved", message: "Fixed", type: "issue_resolved", isRead: false, createdAt: "2026-12-02T09:00:00Z" },
        ],
      },
    });
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/notifications"]}>
        <Routes>
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/projects/:id" element={<Where />} />
        </Routes>
      </MemoryRouter>
    );
    await screen.findByText("New messages in Acme");
    expect(screen.getAllByRole("button", { name: /open chat/i })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: /open chat/i }));
    expect(screen.getByText("at /projects/p1?tab=chat")).toBeInTheDocument();
  });
});
