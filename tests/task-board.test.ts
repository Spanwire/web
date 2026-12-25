// The task board's logic (#453): three groups, the first lines of a task, the holder's session found live (needs you comes from there,
// not from the task), since when, and why an open task waits, in either language, with the stations whose settings help.
import { describe, expect, it } from "vitest";
import type { SessionView, Task, TaskWaiting } from "@/client/types";
import { firstLines, grouped, holderSession, sessionHref, sinceOf, waitingLinks, waitingText } from "@/app/tasks/board";
import { copyFor } from "@/components/copy";

const EN = copyFor("en").tasks;
const DE = copyFor("de").tasks;

export function task(more: Partial<Task> = {}): Task {
  return {
    id: "t1",
    workspace: { id: "w1", name: "Home" },
    text: "Fix the link",
    text_cut: false,
    needs: { coding_agent: null, os: null, station: null },
    state: "open",
    poster: { name: "marcel", person: "marcel" },
    holder: null,
    claim: 0,
    lost_claims: 0,
    result: null,
    result_cut: false,
    waiting: null,
    created_at: "2026-12-25T08:00:00Z",
    claimed_at: null,
    finished_at: null,
    path: "/tasks/t1",
    ...more,
  };
}

const session = (more: Partial<SessionView>) => ({ sessionId: "s1", stationId: "st1", station: "Mac", state: "working", ...more }) as SessionView;
const HOLDER = { name: "mac-claude-1", person: "marcel", station: { id: "st1", name: "Mac" }, session: "s1" };
const waits = (w: Partial<TaskWaiting>): TaskWaiting => ({ reason: "offline", stations: [], detail: null, ...w });

describe("the board's groups", () => {
  it("puts open tasks under Waiting (oldest first), claimed ones under In progress and the rest under Finished (newest first)", () => {
    const g = grouped([
      task({ id: "a", created_at: "2026-12-25T09:00:00Z" }),
      task({ id: "b", created_at: "2026-12-25T08:00:00Z" }),
      task({ id: "c", state: "claimed", claimed_at: "2026-12-25T09:00:00Z" }),
      task({ id: "d", state: "done", finished_at: "2026-12-25T07:00:00Z" }),
      task({ id: "e", state: "cancelled", finished_at: "2026-12-25T10:00:00Z" }),
      task({ id: "f", state: "failed", finished_at: "2026-12-25T08:00:00Z" }),
    ]);
    expect(g.waiting.map(t => t.id)).toEqual(["b", "a"]);
    expect(g.working.map(t => t.id)).toEqual(["c"]);
    expect(g.finished.map(t => t.id)).toEqual(["e", "f", "d"]);
  });

  it("shows the first lines of a task, without blank ones", () => {
    expect(firstLines("one\n\n two \nthree\nfour", 3)).toBe("one\ntwo\nthree");
    expect(firstLines("one")).toBe("one");
  });

  it("dates a task from when it was posted, claimed or finished", () => {
    expect(sinceOf(task())).toBe("2026-12-25T08:00:00Z");
    expect(sinceOf(task({ state: "claimed", claimed_at: "2026-12-25T09:00:00Z" }))).toBe("2026-12-25T09:00:00Z");
    expect(sinceOf(task({ state: "done", finished_at: "2026-12-25T10:00:00Z" }))).toBe("2026-12-25T10:00:00Z");
  });
});

describe("the holder's session", () => {
  it("is found live by its station and session, and says whether it needs you", () => {
    const t = task({ state: "claimed", holder: HOLDER });
    expect(holderSession(t, [session({ sessionId: "s2" }), session({ state: "needs_you" })])).toEqual({
      href: "/sessions/st1/s1",
      needsYou: true,
      station: "Mac",
    });
    expect(holderSession(t, [session({})])?.needsYou).toBe(false);
  });

  it("still links to the session when the live list doesn't have it, and is null without one", () => {
    expect(holderSession(task({ state: "claimed", holder: HOLDER }), [])).toEqual({ href: "/sessions/st1/s1", needsYou: false, station: "Mac" });
    expect(holderSession(task({ state: "claimed", holder: { ...HOLDER, session: null, station: null } }), [])).toBeNull();
    expect(holderSession(task(), [session({})])).toBeNull();
  });

  it("escapes the ids in the link", () => {
    expect(sessionHref("a/b", "c d")).toBe("/sessions/a%2Fb/c%20d");
  });
});

describe("why an open task waits", () => {
  it("says each reason in English and German", () => {
    for (const reason of ["not_yours", "offline", "tasks_off", "no_fit", "busy", "refused", "stopped"] as const) {
      expect(waitingText(waits({ reason }), EN)).not.toBe("");
      expect(waitingText(waits({ reason }), DE)).not.toBe(waitingText(waits({ reason }), EN));
    }
  });

  it("names the stations it is about", () => {
    const busy = waits({ reason: "busy", stations: [{ id: "a", name: "Mac", running: 1, atOnce: 1 }] });
    expect(waitingText(busy, EN)).toBe("Every fitting station is busy (Mac runs 1 of 1). It starts when one is free.");
    expect(waitingText(waits({ reason: "offline", stations: [{ id: "a", name: "Mac", running: 0, atOnce: 1 }] }), EN)).toBe(
      "Mac, which it needs, is offline.",
    );
    expect(waitingText(waits({ reason: "refused", stations: [{ id: "a", name: "Mac", running: 0, atOnce: 1 }], detail: "the folder is gone" }), DE)).toBe(
      "Mac hat sie nicht gestartet: the folder is gone",
    );
  });

  it("links to the settings of the stations whose tasks are off, or to Stations when none is named", () => {
    const off = waits({ reason: "tasks_off", stations: [{ id: "a b", name: "Mac", running: 0, atOnce: 1 }] });
    expect(waitingLinks(off, EN)).toEqual([{ href: "/sessions/a%20b?settings=tasks", label: "Settings of Mac" }]);
    expect(waitingLinks(waits({ reason: "tasks_off" }), EN)).toEqual([{ href: "/sessions", label: "Stations" }]);
    expect(waitingLinks(waits({ reason: "busy" }), EN)).toEqual([]);
  });
});
