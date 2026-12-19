// Starting a session on one of this machine's stations (#320, ADR 0065): over the station's local door through the app's bridge, never
// through the hub. What goes to the door is the wire's local start, without an agent: the local door takes no MCP, a session gets
// Spanwire only from the hub.
import { describe, expect, it, vi } from "vitest";
import type { Bridge } from "@/app/sessions/[station]/[session]/local-source";
import { startLocal } from "@/app/sessions/local-start";
import { fixture } from "./fake-station";

type Frame = { ok?: boolean; result?: unknown; error?: string };
type Request = { action: string; args: Record<string, unknown> };

const STATION = "apple";
const START = fixture<Request>("local/request-start.json");
const STARTED = fixture<Frame>("local/response-start.json");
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
    expect(r).toEqual({ ok: true, value: { name: "devbox-4b19", shortId: "8b0c6f2e", sessionId: "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84" } });
    expect(fetch).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("leaves the folder and the mode to the station when none is chosen, and runs a background session without driving", async () => {
    const { bridge, asked } = fakeBridge({ ok: true, result: { shortId: "1a2b3c4d", name: "devbox-7c2e" } });
    const r = await startLocal(STATION, "", { driven: false, mode: "plan", folder: "  ", remoteControl: true }, bridge);
    expect(asked[0]!.args).toEqual({ prompt: "", driven: false, mode: "", model: null, folder: null, remoteControl: false });
    expect(r).toEqual({ ok: true, value: { name: "devbox-7c2e", shortId: "1a2b3c4d", sessionId: null } });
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
