import { describe, it, expect } from "vitest";
import { mergeMessages, startsGroup, dayLabel } from "../lib/chat";
import type { ChatMessage } from "../types/project";

const msg = (id: string, createdAt: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  projectId: "p1",
  body: `body ${id}`,
  deleted: false,
  author: { id: "u1", displayName: "Tess", email: "t@x.test", role: "business_user" },
  createdAt,
  updatedAt: createdAt,
  ...extra,
});

describe("mergeMessages", () => {
  it("dedupes overlapping polls and keeps oldest-first order", () => {
    const a = msg("a", "2026-12-01T10:00:00Z");
    const b = msg("b", "2026-12-01T10:01:00Z");
    const c = msg("c", "2026-12-01T10:02:00Z");
    expect(mergeMessages([a, b], [b, c, a]).map((m) => m.id)).toEqual(["a", "b", "c"]);
    expect(mergeMessages([c], [a, b]).map((m) => m.id)).toEqual(["a", "b", "c"]);
  });

  it("drops deleted messages", () => {
    const a = msg("a", "2026-12-01T10:00:00Z");
    const b = msg("b", "2026-12-01T10:01:00Z");
    expect(mergeMessages([a, b], [{ ...a, deleted: true, body: null }]).map((m) => m.id)).toEqual(["b"]);
  });

  it("returns the same array when nothing came in", () => {
    const list = [msg("a", "2026-12-01T10:00:00Z")];
    expect(mergeMessages(list, [])).toBe(list);
  });
});

describe("startsGroup", () => {
  const first = msg("a", "2026-12-01T10:00:00Z");
  it("groups quick follow-ups from the same author", () => {
    expect(startsGroup(first, msg("b", "2026-12-01T10:03:00Z"))).toBe(false);
  });
  it("breaks on a new author or a long gap", () => {
    expect(startsGroup(first, msg("b", "2026-12-01T10:01:00Z", { author: { id: "u2", displayName: "O", email: "o@x.test", role: "business_owner" } }))).toBe(true);
    expect(startsGroup(first, msg("b", "2026-12-01T10:06:00Z"))).toBe(true);
  });
});

describe("dayLabel", () => {
  const now = new Date(2026, 11, 2, 12);
  it("names today and yesterday", () => {
    expect(dayLabel(new Date(2026, 11, 2, 9).toISOString(), now)).toBe("Today");
    expect(dayLabel(new Date(2026, 11, 1, 9).toISOString(), now)).toBe("Yesterday");
  });
});
