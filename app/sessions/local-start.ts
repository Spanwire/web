// Starting a session on one of this machine's stations (#320, ADR 0065): over the station's local door through Spanwire's app, never
// through the hub. The door's start takes no agent: a session gets Spanwire's MCP only from the hub, so the local start has none.
import { ask, windowBridge, type Bridge } from "./[station]/[session]/local-source";
import type { Done } from "./run-as";
import type { Drive } from "./StartForm";

/** The local page of a station's session, read and steered over its door. */
export const localPageOf = (station: string, session: string) => `/local/${encodeURIComponent(station)}/${encodeURIComponent(session)}`;

/** A session the station started: its name, short id, and for a driven one its ACP session id, which its local page takes. */
export type LocalStarted = { name: string; shortId: string; sessionId: string | null };

/** The door's start of the form's choices: no folder means the station's start folder, no mode its default; only a driven session has either. */
function startArgs(prompt: string, drive: Drive): Record<string, unknown> {
  return {
    prompt,
    driven: drive.driven,
    mode: drive.driven ? drive.mode : "",
    model: null,
    folder: drive.folder.trim() || null,
    remoteControl: drive.driven && drive.remoteControl,
  };
}

/** What the door answers to a start. */
function startedOf(result: unknown): LocalStarted {
  const r = result as { name: string; shortId: string; sessionId?: string };
  return { name: r.name, shortId: r.shortId, sessionId: r.sessionId ?? null };
}

/** Starts a session on the station, with a first request when given; the station names it. */
export function startLocal(station: string, prompt: string, drive: Drive, bridge: Bridge = windowBridge()): Promise<Done<LocalStarted>> {
  return ask(bridge, station, "start", startArgs(prompt, drive), startedOf);
}
