import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { JiraWebhookPanel } from "../components/JiraWebhookPanel";
import { api } from "../utils/api";

vi.mock("../utils/api", () => ({ api: { getJiraWebhookStatus: vi.fn() } }));

const base = {
  secretConfigured: true,
  pollIntervalMinutes: 360,
  lastDelivery: null,
  last24h: { processed: 0, ignored: 0, stale: 0, duplicate: 0, rejected: 0, failed: 0 },
};

describe("JiraWebhookPanel", () => {
  beforeEach(() => {
    vi.mocked(api.getJiraWebhookStatus).mockResolvedValue({ success: true, data: base });
  });

  it("warns when the webhook secret isn't configured", async () => {
    vi.mocked(api.getJiraWebhookStatus).mockResolvedValue({ success: true, data: { ...base, secretConfigured: false } });
    render(<JiraWebhookPanel />);
    expect(await screen.findByText(/JIRA_WEBHOOK_SECRET/)).toBeInTheDocument();
    expect(screen.getByText(/switched off/i)).toBeInTheDocument();
  });

  it("shows the last delivery and its outcome", async () => {
    vi.mocked(api.getJiraWebhookStatus).mockResolvedValue({
      success: true,
      data: {
        ...base,
        lastDelivery: { event: "jira:issue_updated", issueKey: "UAT-42", outcome: "processed", receivedAt: new Date().toISOString() },
        last24h: { ...base.last24h, processed: 3 },
      },
    });
    render(<JiraWebhookPanel />);
    expect(await screen.findByText("UAT-42")).toBeInTheDocument();
    expect(screen.getByText("Applied")).toBeInTheDocument();
  });

  it("copies the webhook URL", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<JiraWebhookPanel />);
    await screen.findByText(/No deliveries yet/i);
    await user.click(screen.getByRole("button", { name: /copy webhook url/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/api/v1/webhooks/jira`));
  });
});
