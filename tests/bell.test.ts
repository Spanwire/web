// The bell's opening (ADR 0053): what it shows is read at once on the page, then at the hub, up to the newest.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BellState } from "@/client/types";
import { markRead } from "@/components/shell/bell";
import { hub } from "./fake-hub";

const NOTE = { at: "2026-12-15T10:00:00.000Z", kind: "message", text: "hi", href: "/en/messages" };

afterEach(() => vi.unstubAllGlobals());

describe("markRead", () => {
  it("marks every shown one read on the page and tells the hub up to the newest", async () => {
    const asked = hub([200, { marked: 2 }]);
    const state = {
      unread: 3,
      recent: [
        { ...NOTE, id: 9, read: false },
        { ...NOTE, id: 8, read: false },
      ],
    } as unknown as BellState;
    let next = state;
    markRead(state, 2, f => (next = f(state)));
    expect(next.unread).toBe(1);
    expect(next.recent.every(n => n.read)).toBe(true);
    await vi.waitFor(() => expect(asked).toEqual([["POST", "/api/v1/notifications/read", { upTo: 9 }]]));
  });

  it("does nothing when none is unread", () => {
    const asked = hub();
    const state = { unread: 0, recent: [{ ...NOTE, id: 9, read: true }] } as unknown as BellState;
    let changed = false;
    markRead(state, 0, () => (changed = true));
    expect(changed).toBe(false);
    expect(asked).toEqual([]);
  });
});
