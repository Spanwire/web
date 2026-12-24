// Removing the selected sessions (#277): each is removed on its own and never discarded, a session the station keeps for work that
// isn't pushed is named, and the dialog names one by name and more by count.
import { describe, expect, it } from "vitest";
import { removableOf, removedNote, removeEach, removeManyConfirm, removeManyTitle } from "@/app/sessions/session-text";
import type { SessionView } from "@/client/types";
import { EN } from "@/components/copy/en";

const T = EN.sessions;

/** A stopped session with just the fields removing uses. */
function session(name: string): SessionView {
  return { name, sessionId: `id-${name}`, stationId: "box", stopped: true } as SessionView;
}

const ONE = session("devbox-1");
const TWO = session("devbox-2");
const THREE = session("devbox-3");

describe("removing the selected sessions", () => {
  it("asks for each session once, and sorts them into removed, kept and failed", async () => {
    const asked: string[] = [];
    const out = await removeEach(
      [ONE, TWO, THREE],
      async x => {
        asked.push(x.sessionId);
        if (x === TWO) {
          return { ok: true, value: { removed: false } };
        }
        if (x === THREE) {
          return { ok: false, error: "station offline" };
        }
        return { ok: true, value: { removed: true } };
      },
      T,
    );
    expect(asked).toEqual(["id-devbox-1", "id-devbox-2", "id-devbox-3"]);
    expect(out).toEqual({ removed: [ONE], kept: [TWO], failures: ["devbox-3: station offline"] });
  });

  it("says what was removed: one by name, more by count", () => {
    expect(removedNote({ removed: [ONE], kept: [], failures: [] }, T)).toEqual({ ok: true, text: "Removed devbox-1." });
    expect(removedNote({ removed: [ONE, TWO], kept: [], failures: [] }, T)).toEqual({ ok: true, text: "Removed 2 sessions." });
  });

  it("names the ones kept for unpushed work, and the failures, and is then no success", () => {
    const note = removedNote({ removed: [ONE], kept: [TWO, THREE], failures: ["devbox-4: station offline"] }, T);
    expect(note.ok).toBe(false);
    expect(note.text).toBe(
      "Removed devbox-1. Kept, since their work isn't pushed: devbox-2, devbox-3. Remove each on its own to see what would be lost. That didn't work: devbox-4: station offline",
    );
    expect(removedNote({ removed: [], kept: [ONE], failures: [] }, T).text).toMatch(/^Kept, since their work isn't pushed: devbox-1\./);
  });

  it("titles the dialog and its button with one session's name or the count", () => {
    expect(removeManyTitle([ONE], T)).toBe("Remove devbox-1?");
    expect(removeManyConfirm([ONE], T)).toBe("Remove devbox-1");
    expect(removeManyTitle([ONE, TWO], T)).toBe("Remove 2 sessions?");
    expect(removeManyConfirm([ONE, TWO], T)).toBe("Remove 2 sessions");
  });
});

describe("which selected sessions are removed", () => {
  it("leaves out the sessions of offline stations, whose single Remove is disabled too", () => {
    const online = { ...ONE, stationOnline: true };
    const offline = { ...TWO, stationOnline: false };
    expect(removableOf([online, offline])).toEqual([online]);
  });
});
