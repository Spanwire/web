// The overview (ADR 0048, #316): the workspace the address names or the first, its grid from the stream's first view, the person's agents
// as the inspector needs them, the stations online, and the inspector's forms.
import { afterEach, describe, expect, it, vi } from "vitest";
import { overviewActions, readOverview } from "@/app/overview";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

const T = copyFor("en");
const OPS = { id: "w1", name: "Ops", orgId: "o1", org: "Acme", restricted: false, role: "admin", agents: 1, unread: 0 };
const GRID = { workspace: { id: "w1", name: "Ops" }, agents: [], wires: [], messages: [] };

/** An EventSource that answers each stream with GRID once, and says whether it was closed. */
class GridSource {
  /** Every one made. */
  static opened: GridSource[] = [];
  /** Whether close() was called. */
  closed = false;
  constructor(readonly url: string) {
    GridSource.opened.push(this);
  }
  /** Records or answers a listener. */
  addEventListener(event: string, on: (e: { data: string }) => void) {
    if (event === "workspace") {
      queueMicrotask(() => on({ data: JSON.stringify(GRID) }));
    }
  }
  /** Closes it. */
  close() {
    this.closed = true;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  GridSource.opened = [];
});

describe("the overview", () => {
  it("shows the workspace asked for with its grid, the person's agents and the stations online", async () => {
    vi.stubGlobal("EventSource", GridSource);
    const fixer = {
      id: "a1",
      name: "fixer",
      token: { prefix: "ab12" },
      workspaces: [{ workspace: "Ops" }],
      session: { sessionId: "0123456789", station: "box" },
    };
    hub(
      [200, { workspaces: [{ ...OPS, id: "w0", name: "Dev" }, OPS] }],
      [200, { stations: [{ online: true }, { online: false }], sessions: [] }],
      [200, { agents: [fixer], sort: "recent" }],
      [200, { members: [] }],
    );
    const o = await readOverview("w1", T);
    expect(o.state === "shown" && o.chosen.id).toBe("w1");
    expect(o.state === "shown" && o.shown).toEqual({
      initial: GRID,
      own: [{ id: "a1", token: "sw_ab12…", workspaces: ["Ops"], session: expect.stringContaining("01234567") }],
      members: [],
      stations: { online: 1, total: 2 },
    });
    expect(GridSource.opened.map(s => [s.url, s.closed])).toEqual([["/api/live/workspace?id=w1", true]]);
  });

  it("says when there is no workspace yet", async () => {
    hub([200, { workspaces: [] }]);
    expect(await readOverview(null, T)).toEqual({ state: "none" });
  });

  it("writes as oneself and says in which workspace it went, and rotates a token, reading the agents again", async () => {
    const asked = hub([201, { workspace: { name: "Ops" }, message_ids: ["m1"] }], [200, { agentId: "a1", token: "sw_new" }]);
    const after = vi.fn();
    const a = overviewActions(T, after);
    const send = new FormData();
    Object.entries({ to: "fixer, helper", text: "hi", workspace: "w1", sent: "Sent in" }).forEach(([k, v]) => send.set(k, v));
    expect(await a.send(null, send)).toEqual({ ok: true, note: "Sent in Ops" });
    const rotate = new FormData();
    rotate.set("agentId", "a1");
    expect(await a.rotate(null, rotate)).toEqual({ ok: true, secret: "sw_new" });
    expect(asked[0]).toEqual(["POST", "/api/v1/messages", { to: ["fixer", "helper"], text: "hi", workspace: "w1" }]);
    expect(after).toHaveBeenCalledOnce();
  });
});
