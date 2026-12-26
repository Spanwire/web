// The task board's logic (#453, Spanwire #477): three groups, the first lines of a task, the holder's session found live (needs you comes from there,
// not from the task), since when, why an open task waits, in either language, with the way to the setting that would start it, and how a
// task names its poster.
import { describe, expect, it } from "vitest";
import type { SessionView, StationView, TaskWaiting } from "@/client/types";
import { firstLines, grouped, holderLook, holderSession, posterName, sessionHref, sinceOf, waitingLinks, waitingText } from "@/app/tasks/board";
import { taskStations } from "@/app/tasks/tasks";
import { copyFor } from "@/components/copy";
import { EIGHT, task } from "./task-fixture";

const [SEVEN, NINE, TEN] = ["07", "09", "10"].map(h => `2026-12-25T${h}:00:00Z`) as [string, string, string];
const EN = copyFor("en").tasks;
const DE = copyFor("de").tasks;

const session = (more: Partial<SessionView>) => ({ sessionId: "s1", stationId: "st1", station: "Mac", state: "working", ...more }) as SessionView;
const HOLDER = { name: "mac-claude-1", person: "marcel", station: { id: "st1", name: "Mac" }, session: "s1" };
const waits = (w: Partial<TaskWaiting>): TaskWaiting => ({ reason: "offline", stations: [], detail: null, ...w });

describe("the board's groups", () => {
  it("puts open tasks under Waiting (oldest first), claimed ones under In progress and the rest under Finished (newest first)", () => {
    const g = grouped([
      task({ id: "a", created_at: NINE }),
      task({ id: "b", created_at: EIGHT }),
      task({ id: "c", state: "claimed", claimed_at: NINE }),
      task({ id: "d", state: "done", finished_at: SEVEN }),
      task({ id: "e", state: "cancelled", finished_at: TEN }),
      task({ id: "f", state: "failed", finished_at: EIGHT }),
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
    expect(sinceOf(task())).toBe(EIGHT);
    expect(sinceOf(task({ state: "claimed", claimed_at: NINE }))).toBe(NINE);
    expect(sinceOf(task({ state: "done", finished_at: TEN }))).toBe(TEN);
  });
});

describe("the holder's session", () => {
  it("is found live by its station and session, with its live state", () => {
    const t = task({ state: "claimed", holder: HOLDER });
    expect(holderSession(t, [session({ sessionId: "s2" }), session({ state: "needs_you" })])).toEqual({
      href: "/sessions/st1/s1",
      state: "needs_you",
      station: "Mac",
    });
    expect(holderSession(t, [session({})])?.state).toBe("working");
  });

  it("still links to the session when the live list doesn't have it, and is null without one", () => {
    expect(holderSession(task({ state: "claimed", holder: HOLDER }), [])).toEqual({ href: "/sessions/st1/s1", state: null, station: "Mac" });
    expect(holderSession(task({ state: "claimed", holder: { ...HOLDER, session: null, station: null } }), [])).toBeNull();
    expect(holderSession(task(), [session({})])).toBeNull();
  });

  it("escapes the ids in the link", () => {
    expect(sessionHref("a/b", "c d")).toBe("/sessions/a%2Fb/c%20d");
  });
});

describe("how the holder is doing", () => {
  const claimed = (stalledAt: string | null = null) => task({ state: "claimed", holder: HOLDER, stalled_at: stalledAt });
  const look = (stalled: string | null, state: SessionView["state"] | null) =>
    holderLook(claimed(stalled), state ? holderSession(claimed(stalled), [session({ state })]) : holderSession(claimed(stalled), []));

  it("says Working only while the session's live state is working", () => {
    expect(look(null, "working")).toBe("working");
    expect(look(null, "done")).toBeNull();
    expect(look(null, null)).toBeNull();
  });

  it("says Needs you from the live session, before anything the task says", () => {
    expect(look(NINE, "needs_you")).toBe("needs_you");
  });

  it("says it stopped without a result only while the session is neither working nor needs you", () => {
    expect(look(NINE, null)).toBe("stalled");
    expect(look(NINE, "done")).toBe("stalled");
    expect(look(NINE, "working")).toBe("working");
  });

  it("says nothing for a task nobody holds", () => {
    expect(holderLook(task({ stalled_at: NINE }), null)).toBeNull();
    expect(holderLook(task({ state: "done", holder: HOLDER, stalled_at: NINE }), null)).toBeNull();
  });
});

describe("why an open task waits", () => {
  it("says each reason in English and German", () => {
    for (const reason of [
      "not_yours",
      "offline",
      "tasks_off",
      "no_fit",
      "busy",
      "refused",
      "stopped",
      "chained",
      "agent_limit",
      "agent_tasks_off",
      "not_allowed",
    ] as const) {
      expect(waitingText(waits({ reason }), EN)).not.toBe("");
      expect(waitingText(waits({ reason }), DE)).not.toBe(waitingText(waits({ reason }), EN));
    }
  });

  it("names the stations it is about", () => {
    const busy = waits({ reason: "busy", stations: [{ id: "a", name: "Mac", running: 1, atOnce: 1, why: null }] });
    expect(waitingText(busy, EN)).toBe("Every fitting station is busy (Mac runs 1 of 1). It starts when one is free.");
    expect(waitingText(waits({ reason: "offline", stations: [{ id: "a", name: "Mac", running: 0, atOnce: 1, why: null }] }), EN)).toBe(
      "Mac, which it needs, is offline.",
    );
    expect(
      waitingText(waits({ reason: "refused", stations: [{ id: "a", name: "Mac", running: 0, atOnce: 1, why: null }], detail: "the folder is gone" }), DE),
    ).toBe("Mac hat sie nicht gestartet: the folder is gone");
  });

  it("words a busy station by its number at once, or by why it is slow when it runs automatic", () => {
    const busy = (station: TaskWaiting["stations"][number]) => waitingText(waits({ reason: "busy", stations: [station] }), EN);
    expect(busy({ id: "a", name: "Mac", running: 1, atOnce: 2, why: "tasks" })).toBe(
      "Every fitting station is busy (Mac runs 1 of 2). It starts when one is free.",
    );
    expect(busy({ id: "a", name: "Mac", running: 1, atOnce: null, why: "tasks" })).toBe(
      "Every fitting station is busy (Mac runs 1). It starts when one is free.",
    );
    expect(busy({ id: "a", name: "Mac", running: 1, atOnce: null, why: "cpu" })).toBe(
      "Every fitting station is busy (Mac's processor is busy). It starts when one is free.",
    );
  });

  it("links to the settings of the stations whose tasks are off, or to Stations when none is named", () => {
    const off = waits({ reason: "tasks_off", stations: [{ id: "a b", name: "Mac", running: 0, atOnce: 1, why: null }] });
    expect(waitingLinks(off, EN)).toEqual([{ href: "/sessions/a%20b?settings=tasks", label: "Settings of Mac" }]);
    expect(waitingLinks(waits({ reason: "tasks_off" }), EN)).toEqual([{ href: "/sessions", label: "Stations" }]);
    expect(waitingLinks(waits({ reason: "busy" }), EN)).toEqual([]);
  });

  it("links the reasons about an agent's tasks to the account's setting, and none for the others (Spanwire #477)", () => {
    const account = [{ href: "/account", label: "Account settings" }];
    expect(waitingLinks(waits({ reason: "agent_limit" }), EN)).toEqual(account);
    expect(waitingLinks(waits({ reason: "agent_tasks_off" }), EN)).toEqual(account);
    expect(waitingLinks(waits({ reason: "chained" }), EN)).toEqual([]);
    expect(waitingLinks(waits({ reason: "not_allowed" }), EN)).toEqual([]);
  });
});

describe("who posted a task", () => {
  it("names an agent's poster with the person behind it, and a person's own task names them once", () => {
    expect(posterName({ name: "mac-claude-1", person: "marcel" })).toBe("mac-claude-1 (marcel)");
    expect(posterName({ name: "marcel", person: "marcel" })).toBe("marcel");
  });
});

describe("the stations a task may name", () => {
  it("offers the person's connected stations by name, not those that only show presence", () => {
    const st = (name: string, boundary: StationView["boundary"]) => ({ id: name, name, boundary }) as StationView;
    expect(taskStations([st("Mac", "connected"), st("Laptop", "presence"), st("Box", "connected")]).map(s => s.name)).toEqual(["Box", "Mac"]);
  });
});
