// One list of stations in Spanwire's app (#364, Spanwire ADR 0076): a station on this machine is one row, its door joined with its row on
// the hub by its token's prefix, in the page only. A door without a prefix, or with one the hub doesn't know, is a row of its own.
import { describe, expect, it } from "vitest";
import type { LocalStation } from "@/client/local";
import type { StationView } from "@/client/types";
import { joinStations, startsOverDoor, startValueOf } from "@/app/sessions/joined-stations";
import { chosenOf, placesOf } from "@/app/sessions/start-places";
import { copyFor } from "@/components/copy";

const hub = (id: string, name: string, tokenPrefix: string, more: Partial<StationView> = {}) =>
  ({ id, name, tokenPrefix, online: true, machine: null, ...more }) as StationView;

const door = (name: string, tokenPrefix: string | null, more: Partial<LocalStation> = {}): LocalStation => ({
  name,
  held: [],
  approves: false,
  boundary: "connected",
  version: "0.12.0",
  protocol: 2,
  tokenPrefix,
  sessions: [],
  needsYou: 0,
  error: null,
  settings: { allowBypass: false, defaultMode: "auto" },
  door: "open",
  ...more,
});

describe("one list of stations", () => {
  it("is the hub's in a browser", () => {
    const stations = [hub("s1", "Linux box", "Aa11Bb22")];
    expect(joinStations(stations, null)).toEqual([{ key: "s1", name: "Linux box", hub: stations[0], door: null }]);
  });

  it("joins a door with the hub's station of the same token prefix, under the hub's name", () => {
    const cqse = hub("s2", "Mac - CQSE Claude", "Xk3pQ9vR", { boundary: "presence" });
    const d = door("mac-cqse-claude", "Xk3pQ9vR", { boundary: "presence" });
    expect(joinStations([cqse], [d])).toEqual([{ key: "s2", name: "Mac - CQSE Claude", hub: cqse, door: d }]);
  });

  it("keeps a door without a prefix, or with one the hub doesn't know, as a row of its own, and never joins by name", () => {
    const old = hub("s3", "apple", "Old00000", { online: false });
    const apple = door("apple", null, { boundary: "local" });
    const stranger = door("stranger", "Zz99Yy88");
    expect(joinStations([old], [apple, stranger])).toEqual([
      { key: "s3", name: "apple", hub: old, door: null },
      { key: "local:apple", name: "apple", hub: null, door: apple },
      { key: "local:stranger", name: "stranger", hub: null, door: stranger },
    ]);
  });
});

describe("where a session starts", () => {
  it("over the door for a station whose door is open and whose sessions don't go to the hub", () => {
    expect(startsOverDoor({ key: "local:a", name: "a", hub: null, door: door("a", null, { boundary: "local" }) })).toBe(true);
    expect(startsOverDoor({ key: "s", name: "c", hub: hub("s", "c", "Xk3pQ9vR"), door: door("c", "Xk3pQ9vR", { boundary: "presence" }) })).toBe(true);
  });

  it("through the hub for a connected station, one without a door here, and one whose door isn't open", () => {
    expect(startsOverDoor({ key: "s", name: "p", hub: hub("s", "p", "Xk3pQ9vR"), door: door("p", "Xk3pQ9vR") })).toBe(false);
    expect(startsOverDoor({ key: "s", name: "l", hub: hub("s", "l", "Aa11Bb22"), door: null })).toBe(false);
    expect(startsOverDoor({ key: "local:x", name: "x", hub: null, door: door("x", null, { boundary: "local", door: "shut", settings: null }) })).toBe(false);
  });
});

describe("the start form's stations", () => {
  const t = copyFor("en").sessions;
  const linux = hub("s1", "Linux box", "Aa11Bb22");
  const cqse = hub("s2", "Mac - CQSE", "Xk3pQ9vR", { boundary: "presence" });
  const cqseDoor = door("mac-cqse-claude", "Xk3pQ9vR", { boundary: "presence" });
  const apple = door("apple", null, { boundary: "local" });

  it("are the hub's and this machine's in one list, a station on this machine once, over its door", () => {
    expect(placesOf([linux, cqse], [cqseDoor, apple], false, t).map(p => [p.value, p.label, p.enabled])).toEqual([
      ["s1", "Linux box", true],
      ["local:mac-cqse-claude", "Mac - CQSE · On this Mac", true],
      ["local:apple", "apple · On this Mac", true],
    ]);
  });

  it("leave a presence-only station of the hub's without its door here unchoosable, and on a station's page take no door alone", () => {
    expect(placesOf([cqse], null, false, t).map(p => [p.value, p.enabled])).toEqual([["s2", false]]);
    expect(placesOf([cqse], [cqseDoor, apple], true, t).map(p => p.value)).toEqual(["local:mac-cqse-claude"]);
  });
});

const LOCAL_CQSE = "local:cqse";

describe("the station a start goes to", () => {
  const t = copyFor("en").sessions;
  const dev = hub("dev", "development", "Dd11Ee22");
  const cqse = hub("hub-cqse", "Mac - CQSE", "Xk3pQ9vR", { boundary: "presence" });
  const cqseDoor = door("cqse", "Xk3pQ9vR", { boundary: "presence" });

  it("is the same value on a joined row's Start session and in the form's list", () => {
    const joined = joinStations([dev, cqse], [cqseDoor]);
    const row = joined.find(j => j.hub?.id === "hub-cqse")!;
    expect(row.key).toBe("hub-cqse");
    expect(startValueOf(row)).toBe(LOCAL_CQSE);
    const { place } = chosenOf(placesOf([dev, cqse], [cqseDoor], false, t), startValueOf(row), "", t);
    expect(place?.door?.name).toBe("cqse");
  });

  it("is the first that can start while none is chosen", () => {
    expect(chosenOf(placesOf([dev, cqse], [cqseDoor], false, t), "", "", t).place?.value).toBe("dev");
  });

  it("stays the one chosen when its door closes, shown unavailable, and never becomes another station", () => {
    const closed = placesOf([dev, cqse], [{ ...cqseDoor, door: "shut", settings: null }], false, t);
    const { place, shown } = chosenOf(closed, LOCAL_CQSE, "Mac - CQSE · On this Mac", t);
    expect(place).toMatchObject({ value: LOCAL_CQSE, enabled: false, label: "Mac - CQSE · On this Mac (offline)", overDoor: true });
    expect(shown.map(p => p.value)).toContain(LOCAL_CQSE);
  });

  it("stays a hub station chosen once it goes offline, unavailable", () => {
    const { place } = chosenOf(placesOf([{ ...dev, online: false }, cqse], [cqseDoor], false, t), "dev", "development", t);
    expect(place).toMatchObject({ value: "dev", enabled: false });
  });
});
