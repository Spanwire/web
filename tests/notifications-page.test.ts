// The Notifications page's address (#316): the filter it asks the hub for, each value checked, and the paging links.
import { describe, expect, it } from "vitest";
import { filterOf, pageHref } from "@/app/notifications/notifications";

describe("the Notifications page's address", () => {
  it("asks for what the address names, trimmed, and leaves out what is empty or not an id", () => {
    expect(filterOf({ station: "box", kind: "session.needs_you", q: "  deploy ", unread: "1", before: "42" })).toEqual({
      station: "box",
      kind: "session.needs_you",
      query: "deploy",
      unread: true,
      before: 42,
      limit: 50,
    });
    expect(filterOf({ q: "  ", unread: "0", before: "-3" })).toEqual({ limit: 50 });
    expect(filterOf({ before: "x" })).toEqual({ limit: 50 });
  });

  it("keeps the filters in the paging links, from an id back or from the newest", () => {
    expect(pageHref({ station: "box", before: "9", q: "" }, 5)).toBe("/notifications?station=box&before=5");
    expect(pageHref({ station: "box", before: "9" })).toBe("/notifications?station=box");
  });
});
