import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ReportIssueModal } from "../components/ReportIssueModal";
import { api } from "../utils/api";

vi.mock("../utils/api", () => ({
  api: { reportIssue: vi.fn(), enhanceIssue: vi.fn() },
}));

const renderModal = (onSuccess = vi.fn()) =>
  render(
    <ReportIssueModal
      checklistItemId="item-1"
      checklistItemDescription="Sign in with a registered email"
      onClose={vi.fn()}
      onSuccess={onSuccess}
    />
  );

describe("ReportIssueModal", () => {
  beforeEach(() => {
    vi.mocked(api.reportIssue).mockReset().mockResolvedValue({ success: true, data: {} });
  });

  it("keeps Report issue disabled until the description reaches 10 characters", async () => {
    const user = userEvent.setup();
    renderModal();
    const submit = screen.getByRole("button", { name: "Report issue" });
    const box = screen.getByLabelText("Issue description");

    await user.type(box, "fails  ");
    expect(submit).toBeDisabled();
    expect(screen.getByText("5 more needed")).toBeInTheDocument();
    expect(api.reportIssue).not.toHaveBeenCalled();

    await user.type(box, "on login");
    expect(submit).toBeEnabled();
  });

  it("sends the trimmed description and severity", async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    renderModal(onSuccess);

    await user.type(screen.getByLabelText("Issue description"), "  Sign in button does nothing  ");
    await user.click(screen.getByRole("button", { name: "Report issue" }));

    await waitFor(() =>
      expect(api.reportIssue).toHaveBeenCalledWith("item-1", {
        description: "Sign in button does nothing",
        severity: "medium",
      })
    );
    expect(onSuccess).toHaveBeenCalled();
  });

  it("shows the server's reason when the report is rejected", async () => {
    vi.mocked(api.reportIssue).mockRejectedValue(new Error("Issue description must be at least 10 characters"));
    const user = userEvent.setup();
    renderModal();

    await user.type(screen.getByLabelText("Issue description"), "Sign in button does nothing");
    await user.click(screen.getByRole("button", { name: "Report issue" }));

    expect(await screen.findByText("Issue description must be at least 10 characters")).toBeInTheDocument();
  });
});
