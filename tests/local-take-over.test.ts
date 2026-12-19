// This Mac's sessions that need the person (#366): under the side bar's Needs you, marked as local and read only from their door, and taken
// over over the door (local protocol 2, Spanwire ADR 0076), never through the hub.
import { describe, expect, it, vi } from "vitest";
import type { Bridge } from "@/app/sessions/[station]/[session]/local-source";
import { localHrefOf, localTakeable, offHubSessions, takeOverLocal } from "@/app/sessions/local-take-over";
import type { DoorSession, LocalStation } from "@/client/local";
import { copyFor } from "@/components/copy";
import { sideLists } from "@/components/shell/side-lists";
import { fixture } from "./fake-station";

type Request = { action: string; args: Record<string, unknown> };
const TAKE_OVER = fixture<Request>("local/request-take-over.json");
const TAKEN = fixture<{ ok: boolean; result: { sessionId: string } }>("local/response-take-over.json");
const T = copyFor("en");

const session = (sessionId: string, over: Partial<DoorSession> = {}): DoorSession => ({
  sessionId,
  shortId: sessionId.slice(0, 8),
  name: sessionId,
  status: "waiting",
  state: "needs_you",
  stateReason: "",
  firstRequest: null,
  cwd: "/home/you/projects",
  kind: "terminal",
  ...over,
});

const door = (name: string, boundary: LocalStation["boundary"], sessions: DoorSession[], over: Partial<LocalStation> = {}): LocalStation => ({
  name,
  held: [],
  approves: false,
  boundary,
  version: "0.12.0",
  protocol: 2,
  tokenPrefix: null,
  sessions,
  needsYou: sessions.filter(s => s.state === "needs_you").length,
  error: null,
  settings: { allowBypass: false, defaultMode: "auto" },
  door: "open",
  ...over,
});

describe("this machine's sessions under Needs you", () => {
  const apple = door("apple", "local", [
    session("wrike-28"),
    session("driven-1", { kind: "driven", state: "unsaved" }),
    session("busy-1", { state: "working", status: "busy" }),
    session("stopped-1", { status: "stopped" }),
  ]);
  const personal = door("personal", "connected", [session("hub-has-it")]);

  it("are those the hub doesn't have that need the person, marked as local, a terminal one to its row and a driven one to its page", () => {
    const lists = sideLists([], [], [], T, [apple, personal, door("shut", "local", [session("x")], { door: "shut" })]);
    expect(lists.groups.needsYou.map(x => [x.name, x.mark, x.local, x.terminal, x.href])).toEqual([
      ["wrike-28", "waits", true, true, "/sessions#session-local-apple-wrike-28"],
      ["driven-1", "unsaved", true, false, "/local/apple/driven-1"],
    ]);
    expect(lists.groups.working).toEqual([]);
  });

  it("are nowhere in a browser, and New → Session reaches the start form when only this machine's stations can start", () => {
    expect(sideLists([], [], [], T).groups.needsYou).toEqual([]);
    expect(sideLists([], [], [], T, [apple]).newSession).toBe("/sessions?start=session");
  });

  it("leave a connected station's to the hub, and a shut door's out", () => {
    expect(offHubSessions([personal, door("shut", "local", [session("x")], { door: "shut" })])).toEqual([]);
    expect(localHrefOf("apple", session("a"))).toBe("/sessions#session-local-apple-a");
  });
});

describe("continuing one of this machine's sessions in Spanwire", () => {
  it("is offered for one outside Spanwire and not in a turn, on a door that carries take_over", () => {
    const apple = door("apple", "local", []);
    expect(localTakeable(apple, session("a"))).toBe(true);
    expect(localTakeable(apple, session("a", { kind: "driven" }))).toBe(false);
    expect(localTakeable(apple, session("a", { status: "busy" }))).toBe(false);
    expect(localTakeable(door("old", "local", [], { protocol: 1 }), session("a"))).toBe(false);
    // A connected station's sessions continue through the hub, which gives them their agent.
    expect(localTakeable(door("personal", "connected", []), session("a"))).toBe(false);
    expect(localTakeable(door("cqse", "presence", []), session("a"))).toBe(true);
  });

  it("asks the station's door to take it over, as the wire's local take_over without mcp, and nothing of the hub", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const asked: { station: string; action: string; args: Record<string, unknown> }[] = [];
    const bridge: Bridge = {
      stations: () => ({}),
      request: async (station, action, args) => (asked.push({ station, action, args }), TAKEN),
      listen: () => () => undefined,
    };
    const sessionId = TAKE_OVER.args.sessionId as string;
    const r = await takeOverLocal("apple", sessionId, bridge);
    expect(r).toEqual({ ok: true, value: TAKEN.result });
    expect(asked).toEqual([{ station: "apple", action: TAKE_OVER.action, args: { sessionId } }]);
    expect(asked[0]?.args).not.toHaveProperty("mcp");
    expect(fetch).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
