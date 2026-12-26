// The Agents page (#287, #316): the view its address asks for, the filter, how an agent stands, and the forms over one agent, each going
// to the hub and reading the page again.
import { afterEach, describe, expect, it, vi } from "vitest";
import { agentForms, agentsHref, filtered, makeAgent, rememberSort, viewOf } from "@/app/agents/agents";
import { shows, statusOf } from "@/client/agent-order";
import type { MyAgent } from "@/client/types";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

const T = copyFor("en");
const NOW = Date.parse("2026-12-15T12:00:00Z");
const FIXER: MyAgent = {
  id: "a1",
  name: "fixer",
  kind: "claude",
  label: "nightly",
  createdAt: "2026-12-01T00:00:00Z",
  lastSeenAt: new Date(Date.now() - 60_000).toISOString(),
  lastActivityAt: null,
  token: { prefix: "ab12", createdAt: "2026-12-01T00:00:00Z", lastUsedAt: null },
  workspaces: [{ workspaceId: "w1", workspace: "ops", permissions: ["send", "receive"], allowedRecipients: null, allowedSenders: null, monitor: false }],
  session: null,
  grants: { start: false, read: "off", answer: "off", stop: "off" },
};
const IDLE: MyAgent = { ...FIXER, id: "a2", name: "idle", label: null, lastSeenAt: null, token: null, workspaces: [] };

/** A form with these fields. */
function form(fields: Record<string, string>): FormData {
  const f = new FormData();
  Object.entries(fields).forEach(([k, v]) => f.set(k, v));
  return f;
}

afterEach(() => vi.unstubAllGlobals());

describe("the Agents page's view", () => {
  it("takes the sort and filter the address names, and leaves out what it doesn't know", () => {
    expect(viewOf(new URLSearchParams("q=fix&sort=name&show=live"))).toEqual({ q: "fix", sort: "name", show: "live" });
    expect(viewOf(new URLSearchParams("sort=size&show=odd"))).toEqual({ q: "", sort: undefined, show: "all" });
    expect(agentsHref({ q: "fix", sort: "name", show: "all" }, "a1")).toBe("/agents?q=fix&sort=name&id=a1");
  });

  it("finds agents by name, kind, label or workspace among those the filter keeps", () => {
    expect(filtered([FIXER, IDLE], { q: "OPS", show: "all" })).toEqual([FIXER]);
    expect(filtered([FIXER, IDLE], { q: "", show: "unplaced" })).toEqual([IDLE]);
    expect(filtered([FIXER, IDLE], { q: "", show: "tokenless" })).toEqual([IDLE]);
    expect(filtered([FIXER, IDLE], { q: "", show: "live" })).toEqual([FIXER]);
  });

  it("says an agent is live within five minutes of its last call, idle after, offline if never seen", () => {
    expect(statusOf("2026-12-15T11:56:00Z", NOW)).toBe("live");
    expect(statusOf("2026-12-15T11:50:00Z", NOW)).toBe("idle");
    expect(statusOf(null, NOW)).toBe("offline");
    expect(shows(IDLE, "all", NOW)).toBe(true);
  });
});

describe("the Agents page's forms", () => {
  it("go to the hub for one agent and read the page again", async () => {
    const asked = hub([200, { agentId: "a1", token: "sw_new" }], [200, { revoked: true }], [200, {}], [201, {}], [200, {}], [200, {}]);
    const after = vi.fn();
    const f = agentForms(T, after);
    expect(await f.newToken(null, form({ agentId: "a1" }))).toEqual({ ok: true, secret: "sw_new" });
    await f.revokeToken(null, form({ agentId: "a1" }));
    await f.remove(null, form({ agentId: "a1" }));
    await f.join(null, form({ agentId: "a1", workspaceId: "w2" }));
    await f.leave(null, form({ agentId: "a1", workspaceId: "w1" }));
    await f.unbind(null, form({ agentId: "a1" }));
    expect(asked).toEqual([
      ["POST", "/api/v1/agents/a1/token", undefined],
      ["DELETE", "/api/v1/agents/a1/token", undefined],
      ["DELETE", "/api/v1/agents/a1", undefined],
      ["POST", "/api/v1/workspaces/w2/agents", { agent: "a1" }],
      ["DELETE", "/api/v1/workspaces/w1/agents/a1", undefined],
      ["DELETE", "/api/v1/agents/a1/session", undefined],
    ]);
    expect(after).toHaveBeenCalledTimes(6);
  });

  it("make an agent with its token shown once, or say why not, and remember a sort", async () => {
    const asked = hub([201, { agent: { ...FIXER, name: "new" }, token: "sw_once" }], [409, { error: "taken", code: "conflict" }], [200, { sort: "name" }]);
    const make = makeAgent(T, vi.fn());
    expect(await make(null, form({ name: " new ", workspaceId: "w1" }))).toEqual({ ok: true, name: "new", token: "sw_once" });
    expect(await make(null, form({ name: "new" }))).toEqual({ ok: false, error: `${T.errors.conflict} (taken)` });
    await rememberSort("name");
    expect(asked).toEqual([
      ["POST", "/api/v1/agents", { name: "new", workspaceId: "w1" }],
      ["POST", "/api/v1/agents", { name: "new" }],
      ["PUT", "/api/v1/agents/sort", { sort: "name" }],
    ]);
  });
});
