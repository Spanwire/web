// This machine's stations in Spanwire's app (#320, ADR 0065): straight from their local doors through the app's bridge, with each one's
// boundary, and nowhere in a browser. Reading them asks the hub nothing, so no local station's data rides along a call to it.
import { afterEach, describe, expect, it, vi } from "vitest";
import { localStations, type DoorStation } from "@/client/local";
import { fixture } from "./fake-station";

const HELLO = fixture<NonNullable<DoorStation["hello"]> & { settings: { allowBypass: boolean; defaultMode: string } }>("local/hello.json");
const SETTINGS = { allowBypass: HELLO.settings.allowBypass, defaultMode: HELLO.settings.defaultMode };
const SESSIONS = fixture<{ snapshot: { sessions: NonNullable<DoorStation["sessions"]> } }>("local/sessions.json").snapshot.sessions;

/** The bridge's stations, by their door's name, as Spanwire/native's door client gives them. */
const BRIDGE: Record<string, DoorStation> = {
  personal: { hello: { ...HELLO, name: "personal", boundary: "connected" }, sessions: SESSIONS, error: null },
  cqse: { hello: { ...HELLO, name: "cqse", boundary: "presence" }, sessions: SESSIONS, error: null },
  apple: { hello: { ...HELLO, name: "apple", boundary: "local" }, sessions: [], error: null },
  broken: { hello: null, sessions: null, error: "the door refused the app" },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("this machine's stations", () => {
  it("are nowhere in a browser", () => {
    vi.stubGlobal("window", {});
    expect(localStations()).toBeNull();
  });

  it("come from the bridge with their boundary, sessions and what needs the person, by name", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("window", { spanwireNative: { stations: BRIDGE } });
    const needing = SESSIONS.filter(s => s.state === "needs_you").length;
    expect(localStations()).toEqual([
      {
        name: "apple",
        boundary: "local",
        version: HELLO.version,
        protocol: HELLO.protocol,
        tokenPrefix: HELLO.tokenPrefix,
        sessions: [],
        needsYou: 0,
        error: null,
        settings: SETTINGS,
        door: "open",
      },
      {
        name: "broken",
        boundary: null,
        version: null,
        protocol: null,
        tokenPrefix: null,
        sessions: [],
        needsYou: 0,
        error: "the door refused the app",
        settings: null,
        door: "shut",
      },
      {
        name: "cqse",
        boundary: "presence",
        version: HELLO.version,
        protocol: HELLO.protocol,
        tokenPrefix: HELLO.tokenPrefix,
        sessions: SESSIONS,
        needsYou: needing,
        error: null,
        settings: SETTINGS,
        door: "open",
      },
      {
        name: "personal",
        boundary: "connected",
        version: HELLO.version,
        protocol: HELLO.protocol,
        tokenPrefix: HELLO.tokenPrefix,
        sessions: SESSIONS,
        needsYou: needing,
        error: null,
        settings: SETTINGS,
        door: "open",
      },
    ]);
    expect(needing).toBeGreaterThan(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("are opening their door until it says hello, and shut once it refuses or can't be reached", () => {
    const opening: DoorStation = { hello: null, sessions: null, error: null };
    const unreachable: DoorStation = { hello: null, sessions: null, error: "cannot connect: Connection refused" };
    vi.stubGlobal("window", { spanwireNative: { stations: { opening, unreachable } } });
    expect(localStations()?.map(s => [s.name, s.door, s.boundary])).toEqual([
      ["opening", "opening", null],
      ["unreachable", "shut", null],
    ]);
  });
});
