// This Mac's sessions that need the person (#366): listed under Needs you, read only from their station's door, and taken over over the
// door (Spanwire ADR 0076, local protocol 2) as a hub session is (#253). Nothing of them goes to the hub.
import type { DoorSession, LocalStation } from "@/client/local";
import { ask, windowBridge, type Bridge } from "./[station]/[session]/local-source";
import { localPageOf } from "./local-start";
import type { Done } from "./run-as";

/** The door's protocol that carries take_over. */
const TAKE_OVER_PROTOCOL = 2;

/** The id of a session's row under This Mac on the Stations page, which the side bar links to for a session not driven yet. */
export const localRowId = (station: string, sessionId: string) => `session-local-${station}-${sessionId}`;

/** Where a session of this machine opens: a driven one on its local page, any other at its row on the Stations page, to be taken over. */
export function localHrefOf(station: string, x: DoorSession): string {
  return x.kind === "driven" ? localPageOf(station, x.sessionId) : `/sessions#${encodeURIComponent(localRowId(station, x.sessionId))}`;
}

/** Whether the person is needed: the session waits on them, or has work not saved yet; never a stopped one. */
export const needsYou = (x: DoorSession) => x.status !== "stopped" && (x.state === "needs_you" || x.state === "unsaved");

/**
 * This machine's sessions the hub doesn't have: those of a station whose sessions stay off the hub (presence or local) with its door open.
 * A connected station's are the hub's, listed from there.
 */
export function offHubSessions(doors: LocalStation[] | null): { station: string; x: DoorSession }[] {
  return (doors ?? []).filter(d => d.door === "open" && d.boundary !== "connected").flatMap(d => d.sessions.map(x => ({ station: d.name, x })));
}

/**
 * Whether a session of this machine can continue in Spanwire over its door: run outside it, not in the middle of a turn, on a door that
 * carries take_over, of a station whose sessions stay off the hub. A connected station's continues through the hub, which gives it its agent.
 */
export const localTakeable = (door: LocalStation, x: DoorSession) =>
  door.boundary !== "connected" && (door.protocol ?? 0) >= TAKE_OVER_PROTOCOL && x.kind !== "driven" && x.status !== "busy" && x.status !== "stopped";

/** What the door answers to a take-over: the session, now driven, under its ACP session id. */
export type TakenOver = { name: string; shortId: string; sessionId: string };

/** Has the station take the session over as a driven one, in its default mode; over its door, never through the hub. */
export function takeOverLocal(station: string, sessionId: string, bridge: Bridge = windowBridge()): Promise<Done<TakenOver>> {
  return ask(bridge, station, "take_over", { sessionId }, r => r as TakenOver);
}
