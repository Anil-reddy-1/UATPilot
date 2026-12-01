import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AddChecklistItemForm } from "../components/AddChecklistItemForm";
import { api } from "../utils/api";

vi.mock("../utils/api", () => ({
  api: { addChecklistItem: vi.fn() },
}));

const members = [{ id: "u1", email: "tess@acme.test", displayName: "Tess Tester", role: "business_user" as const, addedAt: "" }];
const groups = [{ id: "g1", name: "Login" }];

describe("AddChecklistItemForm", () => {
  beforeEach(() => {
    vi.mocked(api.addChecklistItem).mockResolvedValue({ success: true, data: { id: "new-item" } });
  });

  it("won't submit without a description", async () => {
    render(<AddChecklistItemForm checklistId="c1" members={members} groups={groups} canAssign onAdded={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Add item" })).toBeDisabled();
  });

  it("submits the description with BRD reference, then reports back", async () => {
    const user = userEvent.setup();
    const onAdded = vi.fn();
    render(<AddChecklistItemForm checklistId="c1" members={members} groups={groups} canAssign onAdded={onAdded} onCancel={vi.fn()} />);

    await user.type(screen.getByLabelText("What should the tester check?"), "Log out from the profile menu");
    await user.type(screen.getByLabelText("BRD reference"), "AC-12");
    await user.click(screen.getByRole("button", { name: "Add item" }));

    await waitFor(() =>
      expect(api.addChecklistItem).toHaveBeenCalledWith("c1", {
        description: "Log out from the profile menu",
        sourceAcReference: "AC-12",
      })
    );
    expect(onAdded).toHaveBeenCalled();
  });

  it("shows the server's error message", async () => {
    vi.mocked(api.addChecklistItem).mockRejectedValue(new Error("Assignee must be a member of this project"));
    const user = userEvent.setup();
    render(<AddChecklistItemForm checklistId="c1" members={members} groups={groups} canAssign onAdded={vi.fn()} onCancel={vi.fn()} />);
    await user.type(screen.getByLabelText("What should the tester check?"), "Something");
    await user.click(screen.getByRole("button", { name: "Add item" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Assignee must be a member of this project");
  });
});
