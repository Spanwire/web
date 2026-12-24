// Archiving stopped sessions (#337): the table's filter keeps archived sessions out of all and every state and lists them under Archived,
// Archive is offered for a stopped session only, and archiving several says how it went.
import { describe, expect, it } from "vitest";
import { actionsOf, countsOf, shownOf } from "@/app/sessions/session-text";
import { archiveEach } from "@/app/sessions/useArchive";
import type { SessionView } from "@/client/types";
import { EN } from "@/components/copy/en";

const T = EN.sessions;

/** A session with just the fields the filter and archiving use. */
function session(name: string, over: Partial<SessionView> = {}): SessionView {
  return {
    name,
    sessionId: `id-${name}`,
    stationId: "box",
    station: "box",
    state: "stopped",
    stopped: true,
    archived: false,
    status: "stopped",
    reportedState: "done",
    title: null,
    firstRequest: null,
    agent: null,
    clones: [],
    ...over,
  } as SessionView;
}

const RUNNING = session("running", { state: "working", stopped: false, status: "busy", reportedState: "working" });
const STOPPED = session("stopped");
const ARCHIVED = session("archived", { archived: true });

describe("the Archived filter", () => {
  it("counts archived sessions apart from their state", () => {
    const counts = countsOf([RUNNING, STOPPED, ARCHIVED]);
    expect(counts.working).toBe(1);
    expect(counts.stopped).toBe(1);
    expect(counts.archived).toBe(1);
  });

  it("leaves archived sessions out of all and their state, and shows only them under Archived, search included", () => {
    const all = [RUNNING, STOPPED, ARCHIVED];
    expect(shownOf(all, "all", "", false)).toEqual([RUNNING, STOPPED]);
    expect(shownOf(all, "stopped", "", false)).toEqual([STOPPED]);
    expect(shownOf(all, "archived", "", false)).toEqual([ARCHIVED]);
    expect(shownOf(all, "archived", "arch", false)).toEqual([ARCHIVED]);
    expect(shownOf(all, "archived", "nothing", false)).toEqual([]);
  });
});

describe("archiving", () => {
  it("is offered for a stopped session that isn't archived yet", () => {
    expect(actionsOf(STOPPED).archive).toBe(true);
    expect(actionsOf(RUNNING).archive).toBe(false);
    expect(actionsOf(ARCHIVED).archive).toBe(false);
  });

  it("archives each session once and says how it went: one by name, more by count, failures named", async () => {
    const asked: string[] = [];
    const one = await archiveEach([STOPPED], async x => (asked.push(x.sessionId), { ok: true }), T);
    expect(one).toEqual({ ok: true, text: "Archived stopped; write to it or resume it, and it is back." });
    const many = await archiveEach([STOPPED, ARCHIVED, RUNNING], async x => (x === RUNNING ? { ok: false, error: "station offline" } : { ok: true }), T);
    expect(many).toEqual({ ok: false, text: "Archived 2 sessions; write to one or resume it, and it is back. That didn't work: running: station offline" });
    expect(asked).toEqual(["id-stopped"]);
  });
});
