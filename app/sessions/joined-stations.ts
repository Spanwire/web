// One list of stations in Spanwire's app (#364, Spanwire ADR 0076): a station on this machine is one row, its door joined with its row on
// the hub by its token's prefix. They are joined here, in the page only: nothing of a door goes to the hub, and nothing is joined by name,
// which the person chooses on both sides.
import type { LocalStation } from "@/client/local";
import type { StationView } from "@/client/types";

/** A station once: its row on the hub, its door on this machine, or both; keyed by the hub's id, or `local:<name>` for a door alone. */
export type JoinedStation = { key: string; name: string; hub: StationView | null; door: LocalStation | null };

/** The hub's stations, each with its door here when it has one, then the doors the hub has no row for; the hub's order, then the doors'. */
export function joinStations(hub: StationView[], doors: LocalStation[] | null): JoinedStation[] {
  const byPrefix = new Map((doors ?? []).filter(d => d.tokenPrefix).map(d => [d.tokenPrefix as string, d]));
  const joined = hub.map(s => ({ key: s.id, name: s.name, hub: s, door: byPrefix.get(s.tokenPrefix) ?? null }));
  const used = new Set(joined.map(j => j.door).filter(d => d !== null));
  const alone = (doors ?? []).filter(d => !used.has(d)).map(d => ({ key: localKey(d.name), name: d.name, hub: null, door: d }));
  return [...joined, ...alone];
}

/** The key of a door the hub has no row for, and the start form's value for a start over a door. */
export const localKey = (name: string) => `local:${name}`;

/** Whether a start value is a door's (localKey). */
export const isLocalKey = (value: string) => value.startsWith("local:");

/** The start form's value for the station: `local:<door's name>` when it starts over its door, else the hub's id. The row and the form share it. */
export function startValueOf(j: JoinedStation): string {
  return startsOverDoor(j) ? localKey((j.door as LocalStation).name) : (j.hub?.id ?? localKey(j.name));
}

/**
 * Whether a session on the station starts over its door: when the door is open and the station's sessions don't go to the hub (presence or
 * local, station ADR 0017). A connected station starts through the hub, which gives the session its agent.
 */
export function startsOverDoor(j: JoinedStation): boolean {
  const d = j.door;
  return !!d && d.door === "open" && !!d.settings && d.boundary !== "connected";
}

/** Whether a session starts on the hub's station through the hub: while it is online, and not presence-only, whose sessions the hub never sees. */
export const startsThroughHub = (s: StationView | null): boolean => !!s?.online && s.boundary !== "presence";
