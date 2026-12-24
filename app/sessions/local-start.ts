// Starting a session on one of this machine's stations (#320, ADR 0065): over the station's local door through Spanwire's app, never
// through the hub. The door's start takes no agent of the hub's: on a presence station it may name the agent the session works as
// (`reachableAs`, door protocol 3, #378), which the station asks the hub for itself.
import { ask, windowBridge, type Bridge } from "./[station]/[session]/local-source";
import { fill } from "@/components/fill";
import type { SessionsCopy } from "./copy";
import type { Done } from "./run-as";
import type { Drive } from "./DrivenFields";

/** The local page of a station's session, read and steered over its door. */
export const localPageOf = (station: string, session: string) => `/local/${encodeURIComponent(station)}/${encodeURIComponent(session)}`;

/** The agent a session works as (#378): its name, and whether Spanwire gave it, else why not. */
export type ReachableAs = { name: string; reachable: boolean; reason?: string };

/**
 * A session the station started: its name, short id, for a driven one its ACP session id, which its local page takes, and the agent it works
 * as when the start named one.
 */
export type LocalStarted = { name: string; shortId: string; sessionId: string | null; reachableAs: ReachableAs | null };

/** The door's start of the form's choices: no folder means the station's start folder, no mode its default; only a driven session has either. */
function startArgs(prompt: string, drive: Drive): Record<string, unknown> {
  return {
    prompt,
    driven: drive.driven,
    mode: (drive.driven && drive.mode) || "",
    model: null,
    folder: drive.folder.trim() || null,
    remoteControl: drive.driven && drive.remoteControl === true,
    // only a driven session works as an agent; the door refuses it anywhere but on a presence station
    ...(drive.driven && drive.reachableAs?.trim() ? { reachableAs: drive.reachableAs.trim() } : {}),
  };
}

/** What the door answers to a start. */
function startedOf(result: unknown): LocalStarted {
  const r = result as { name: string; shortId: string; sessionId?: string; reachableAs?: ReachableAs };
  return { name: r.name, shortId: r.shortId, sessionId: r.sessionId ?? null, reachableAs: r.reachableAs ?? null };
}

/** Starts a session on the station, with a first request when given; the station names it. */
export function startLocal(station: string, prompt: string, drive: Drive, bridge: Bridge = windowBridge()): Promise<Done<LocalStarted>> {
  return ask(bridge, station, "start", startArgs(prompt, drive), startedOf);
}

/** What the session page's intro says of the agent a session works as (#378): " · Reachable as apple", or why not; "" for none. */
export function reachableText(session: unknown, t: SessionsCopy): string {
  const named = (session as { reachableAs?: ReachableAs | null }).reachableAs;
  if (!named) {
    return "";
  }
  if (named.reachable) {
    return ` · ${fill(t.reachableYes, { name: named.name })}`;
  }
  return ` · ${fill(t.reachableNo, { name: named.name, reason: named.reason ?? "" })}`;
}
