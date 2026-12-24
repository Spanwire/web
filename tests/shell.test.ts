// The shell's logic apart from its components (#316): the side bar's lists from the sessions and chats, where it marks what is open, and
// the search over the hub's API.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Conversation, SessionView } from "@/client/types";
import { copyFor } from "@/components/copy";
import { searchEverything } from "@/components/shell/search";
import { hereOf, sideLists } from "@/components/shell/side-lists";

const T = copyFor("en");

/** A session with what the side bar reads of it. */
function session(over: Partial<SessionView>): SessionView {
  return {
    sessionId: "s",
    name: "s",
    kind: "driven",
    stationId: "box",
    station: "box",
    state: "done",
    statusSince: null,
    startedAt: null,
    title: null,
    shortId: null,
    agent: null,
    firstRequest: null,
    clones: [],
    ...over,
    // The hub labels every listed session (#417); here by its name, unless a test gives one.
    label: over.label ?? over.name ?? "s",
  } as SessionView;
}

/** A conversation with what the side bar reads of it. */
const chat = (agent: string, at: string, over: Partial<Conversation> = {}) =>
  ({ agent, person: "ana", key: `${agent}@ana`, unread: 0, session: null, last: { at }, ...over }) as Conversation;

afterEach(() => vi.unstubAllGlobals());

describe("the side bar's lists", () => {
  it("groups sessions by state, newest move first, and lists the chats that are not a session's", () => {
    const lists = sideLists(
      [
        session({ sessionId: "a", name: "a", state: "working", statusSince: "2026-12-15T10:00:00Z" }),
        session({ sessionId: "b", name: "b", state: "needs_you", statusSince: "2026-12-15T09:00:00Z" }),
        session({ sessionId: "c", name: "c", state: "unsaved", statusSince: "2026-12-15T11:00:00Z" }),
        session({ sessionId: "d", name: "d", state: "stopped", kind: "background" }),
        session({ sessionId: "e", name: "e", state: "done" }),
        session({ sessionId: "f", name: "f", state: "stopped", archived: true }),
      ],
      [
        chat("old", "2026-12-14T00:00:00Z"),
        chat("new", "2026-12-15T00:00:00Z", { unread: 2 }),
        chat("bound", "2026-12-15T01:00:00Z", { session: { station: "box", session: "a" } }),
      ],
      [{ id: "box", online: true }],
      T,
    );
    expect(lists.groups.needsYou.map(x => [x.name, x.mark])).toEqual([
      ["c", "unsaved"],
      ["b", "waits"],
    ]);
    expect(lists.groups.working.map(x => [x.name, x.mark])).toEqual([["a", "working"]]);
    expect(lists.groups.stopped.map(x => [x.name, x.terminal])).toEqual([["d", true]]);
    expect(lists.groups.idle.map(x => [x.name, x.mark])).toEqual([["e", undefined]]);
    expect(lists.groups.chats.map(x => [x.name, x.mark])).toEqual([
      ["new", "unread"],
      ["old", undefined],
    ]);
    expect(lists.newSession).toBe("/sessions/box?start=session");
  });

  it("offers to add a station when none is online, and marks a session's page as here", () => {
    expect(sideLists([], [], [{ id: "box", online: false }], T).newSession).toBe("/sessions?add=station");
    expect(hereOf({ here: "s1", stationId: "b x", sessionId: "s1" })).toBe("/sessions/b%20x/s1");
    expect(hereOf({ here: "Agents", nav: "agents" })).toBeUndefined();
  });
});

describe("the side bar's search", () => {
  it("finds sessions by name and messages through the hub, a message with a session's agent opening that session", async () => {
    const fetch = vi.fn(
      async (_url: string) =>
        new Response(
          JSON.stringify({
            messages: [
              { id: "m1", from: "ana", from_person: "ana", to: "fixer", to_person: "ana", text: "go", created_at: "t1" },
              { id: "m2", from: "bot", from_person: "ben", to: "ana", to_person: "ana", text: "hi", created_at: "t2" },
            ],
          }),
        ),
    );
    vi.stubGlobal("fetch", fetch);
    const all = [session({ sessionId: "s1", name: "fix-login", agent: "fixer" }), session({ sessionId: "s2", name: "other" })];
    const found = await searchEverything(" fix ", "ana", all);
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/v1/messages?query=fix&limit=6");
    expect(found.sessions.map(x => x.name)).toEqual(["fix-login"]);
    expect(found.messages.map(m => [m.with, m.href])).toEqual([
      ["fixer", "/sessions/box/s1"],
      ["bot", "/messages?with=bot%40ben"],
    ]);
  });

  it("finds archived sessions too, marked archived (#337)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ messages: [] }))),
    );
    const found = await searchEverything("old", "ana", [session({ sessionId: "s3", name: "old-fix", state: "stopped", archived: true })]);
    expect(found.sessions.map(x => [x.name, x.state])).toEqual([["old-fix", "archived"]]);
  });

  it("asks nothing for an empty query", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(await searchEverything("  ", "ana", [])).toEqual({ sessions: [], messages: [] });
    expect(fetch).not.toHaveBeenCalled();
  });
});
