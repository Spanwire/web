// Starting a session on one of this machine's stations (#320, ADR 0065): over the station's local door through the app's bridge, never
// through the hub. What goes to the door is the wire's local start, without an agent: the local door takes no MCP, a session gets
// Spanwire only from the hub.
import { describe, expect, it, vi } from "vitest";
import type { Bridge } from "@/app/sessions/[station]/[session]/local-source";
import { reachableText, startLocal } from "@/app/sessions/local-start";
import { namesAgents } from "@/app/sessions/start-places";
import type { LocalStation } from "@/client/local";
import { copyFor } from "@/components/copy";
import { fixture } from "./fake-station";

type Frame = { ok?: boolean; result?: unknown; error?: string };
type Request = { action: string; args: Record<string, unknown> };

const STATION = "apple";
const START = fixture<Request>("local/request-start.json");
const STARTED = fixture<Frame>("local/response-start.json");
const T = copyFor("en").sessions;
const START_AS = fixture<Request>("local/request-start-reachable.json");
const REACHABLE = fixture<Frame>("local/response-start-reachable.json");
const UNREACHABLE = fixture<Frame>("local/response-start-unreachable.json");
const DRIVEN = { driven: true, mode: "auto", folder: "/home/you/projects/webapp", remoteControl: false };

/** The app's bridge, its door answering every request with `frame`; `asked` records what went to which station. */
function fakeBridge(frame: Frame | Error) {
  const asked: { station: string; action: string; args: Record<string, unknown> }[] = [];
  const bridge: Bridge = {
    stations: () => ({}),
    request: async (station, action, args) => {
      asked.push({ station, action, args });
      if (frame instanceof Error) {
        throw frame;
      }
      return frame;
    },
    listen: () => () => undefined,
  };
  return { bridge, asked };
}

describe("starting a session on a local station", () => {
  it("asks the station's door to start it, as the wire's local start, and nothing of the hub", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { bridge, asked } = fakeBridge(STARTED);
    const r = await startLocal(STATION, START.args.prompt as string, DRIVEN, bridge);
    const args = { ...START.args };
    delete args.name;
    expect(asked).toEqual([{ station: STATION, action: "start", args }]);
    expect(asked[0]!.args).not.toHaveProperty("mcp");
    expect(r).toEqual({ ok: true, value: { name: "devbox-4b19", shortId: "8b0c6f2e", sessionId: "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84", reachableAs: null } });
    expect(fetch).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("leaves the folder and the mode to the station when none is chosen, and runs a background session without driving", async () => {
    const { bridge, asked } = fakeBridge({ ok: true, result: { shortId: "1a2b3c4d", name: "devbox-7c2e" } });
    const r = await startLocal(STATION, "", { driven: false, mode: "plan", folder: "  ", remoteControl: true }, bridge);
    expect(asked[0]!.args).toEqual({ prompt: "", driven: false, mode: "", model: null, folder: null, remoteControl: false });
    expect(r).toEqual({ ok: true, value: { name: "devbox-7c2e", shortId: "1a2b3c4d", sessionId: null, reachableAs: null } });
  });
});

describe("a local start that doesn't work", () => {
  it("says why the door refused, or why the bridge failed", async () => {
    expect(await startLocal(STATION, "", DRIVEN, fakeBridge({ ok: false, error: "the folder is outside the roots" }).bridge)).toEqual({
      ok: false,
      error: "the folder is outside the roots",
    });
    expect(await startLocal(STATION, "", DRIVEN, fakeBridge(new Error("the door is shut")).bridge)).toEqual({
      ok: false,
      error: "Error: the door is shut",
    });
  });
});

describe("a driven session on a presence station reachable as an agent (#378)", () => {
  it("asks the door for the agent's name, trimmed, as the wire's start with reachableAs, and says it is reachable", async () => {
    const { bridge, asked } = fakeBridge(REACHABLE);
    const r = await startLocal(STATION, START_AS.args.prompt as string, { ...DRIVEN, reachableAs: "  apple " }, bridge);
    const args = { ...START_AS.args };
    delete args.name;
    expect(asked).toEqual([{ station: STATION, action: "start", args }]);
    expect(r.ok && r.value.reachableAs).toEqual({ name: "apple", reachable: true });
    expect(reachableText(r.ok ? { reachableAs: r.value.reachableAs } : {}, T)).toContain("apple");
  });

  it("names no agent for a background session or an empty name", async () => {
    const { bridge, asked } = fakeBridge(STARTED);
    await startLocal(STATION, "", { ...DRIVEN, driven: false, reachableAs: "apple" }, bridge);
    await startLocal(STATION, "", { ...DRIVEN, reachableAs: "   " }, bridge);
    expect(asked.map(a => a.args)).not.toContainEqual(expect.objectContaining({ reachableAs: expect.anything() }));
  });

  it("starts all the same when the hub refuses the name, and says why", async () => {
    const r = await startLocal(STATION, "", { ...DRIVEN, reachableAs: "apple" }, fakeBridge(UNREACHABLE).bridge);
    const as = r.ok ? r.value.reachableAs : null;
    expect(as).toMatchObject({ name: "apple", reachable: false });
    expect(reachableText({ reachableAs: as }, T)).toContain(as!.reason);
    expect(reachableText({}, T)).toBe("");
  });

  it("is offered only on a presence station whose door speaks protocol 3", () => {
    const door = (boundary: LocalStation["boundary"], protocol: number) => ({ boundary, protocol }) as LocalStation;
    expect(namesAgents(door("presence", 3))).toBe(true);
    expect(namesAgents(door("presence", 2))).toBe(false);
    expect(namesAgents(door("local", 3))).toBe(false);
    expect(namesAgents(door("connected", 3))).toBe(false);
    expect(namesAgents(null)).toBe(false);
  });
});
