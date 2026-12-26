// The Sessions pages' actions (#316): each is one call to the hub's API as the person signed in, which checks the input against the same
// fields as the MCP tools; refusals come back in the reader's language (run-as.ts).
import { call } from "@/client/hub";
import type { Selection } from "@/client/types";
import { done, given } from "./run-as";

export type { Done } from "./run-as";

/** A session on a station, as the hub's session operations take it. */
const at = (input: { stationId: string; sessionId: string }) => ({ params: { session: input.sessionId }, body: { station: input.stationId } });

/** Starts a session on a station, with a first request when given, as the agent picked or a new one (ADR 0054); driven or not (#222). */
export async function start(input: {
  station: string;
  prompt: string;
  bindAgent: string;
  workspaces?: string[];
  driven?: boolean;
  mode?: string;
  folder?: string;
  remoteControl?: boolean;
  /** The connectors and plugins of a driven start (ADR 0071); left out, everything the station offers. */
  selection?: Selection;
  /** The agent that runs a driven start, one the station offers (#443); left out, Claude Code. */
  codingAgent?: string;
}) {
  return done(call("startSession", { body: { ...given(input), station: input.station } }));
}

/** Puts the session's agent into the workspaces ticked in the Workspaces… picker (#286); answers the agent and the workspaces' ids. */
export async function joinWorkspaces(input: { agent: string; workspaces: string[] }) {
  const joined = await Promise.all(
    input.workspaces.map(workspaceId => done(call("addAgentToWorkspace", { params: { workspaceId }, body: { agent: input.agent } }))),
  );
  return joined.find(r => !r.ok) ?? { ok: true as const, value: { agent: input.agent, joined: input.workspaces } };
}

/** Stops a session on a station. */
export async function stop(input: { stationId: string; sessionId: string }) {
  return done(call("stopSession", at(input)));
}

/** Switches a driven session's Remote Control (claude.ai) on or off, without a restart (#293); answers the state its station holds. */
export async function setRemoteControl(input: { stationId: string; sessionId: string; remoteControl: boolean }) {
  return done(
    call("setSessionRemoteControl", { params: { session: input.sessionId }, body: { station: input.stationId, remoteControl: input.remoteControl } }),
  );
}

/** Takes a session out of Needs you until something new happens in it (#240), or (back) brings it back. */
export async function dismiss(input: { stationId: string; sessionId: string; back?: boolean }) {
  if (input.back) {
    return done(call("undismissSession", { params: { session: input.sessionId }, query: { station: input.stationId } }));
  }
  return done(call("dismissSession", at(input)));
}

/**
 * Archives a stopped session (#337): out of the lists, still on its station and resumable; (back) brings it back among the stopped ones
 * without resuming it.
 */
export async function archive(input: { stationId: string; sessionId: string; back?: boolean }) {
  if (input.back) {
    return done(call("unarchiveSession", { params: { session: input.sessionId }, query: { station: input.stationId } }));
  }
  return done(call("archiveSession", at(input)));
}

/** Resumes a stopped driven session without a prompt (#337): its process starts again on the same conversation. */
export async function resume(input: { stationId: string; sessionId: string }) {
  return done(call("reloadSession", at(input)));
}

/** Continue in Spanwire (#253): takes a terminal session over as a driven one; its claude in the terminal ends. */
export async function takeOver(input: { stationId: string; sessionId: string }) {
  return done(call("takeOverSession", at(input)));
}

/** Wakes a session with a message: it is resumed with the message as its next turn. */
export async function wake(input: { stationId: string; sessionId: string; message: string }) {
  return done(call("wakeSession", { params: { session: input.sessionId }, body: { station: input.stationId, message: input.message } }));
}

/**
 * Removes a stopped session. Without discardUnpushed it removes only what is safe, and answers with what would be lost otherwise; the page
 * passes discardUnpushed only after the person confirmed losing exactly that.
 */
export async function remove(input: { stationId: string; sessionId: string; discardUnpushed?: string }) {
  const body = { station: input.stationId, ...given({ discardUnpushed: input.discardUnpushed }) };
  return done(call("removeSession", { params: { session: input.sessionId }, body }));
}

/** Closes a tmux session on a station that no Claude Code session runs in. */
export async function closeTmux(input: { stationId: string; name: string }) {
  return done(call("killTmux", { params: { station: input.stationId, name: input.name } }));
}

/** Asks a station to report its sessions again. */
export async function refresh(stationId: string) {
  return done(call("refreshStation", { params: { station: stationId } }));
}

/** Wakes an offline station's machine (#322): the hub asks another online station of yours in its network to send a wake-up packet. */
export async function wakeMachine(stationId: string) {
  return done(call("wakeStation", { params: { station: stationId } }));
}

/** Asks a station to update itself through its package manager (#67); ok means it started, its `selfUpdate` says how it goes. */
export async function update(stationId: string) {
  return done(call("updateStation", { params: { station: stationId } }));
}

/** Revokes a station's token, so it can no longer connect. */
export async function revoke(stationId: string) {
  return done(call("revokeStation", { params: { station: stationId } }));
}

/** Edits a station: its name, its machine's name and what its install command carries, an empty field the station's default (#273). */
export async function edit(input: {
  stationId: string;
  name: string;
  machine: string | null;
  startDir: string;
  claudeCommand: string;
  claudeConfigDir: string;
}) {
  const { stationId, ...body } = input;
  return done(call("editStation", { params: { station: stationId }, body }));
}

/** Gives a station a new token and answers with its install command, once; the old token stops at once (#273). */
export async function reissue(stationId: string) {
  return done(call("reissueStation", { params: { station: stationId } }), r => ({ name: r.station.name, install: r.install }));
}

/** Changes a station's settings; answers them as the station applied them. */
export async function configure(input: {
  stationId: string;
  allowSlashCommands: boolean;
  allowBypass: boolean;
  defaultMode: string;
  roots: string[];
  stopIdleAfterMinutes?: number;
  defaultRemoteControl: boolean;
  /** What becomes of a session's working copies once it is finished (#68); left out for a station that doesn't report it. */
  workingCopies?: "keep" | "clean";
}) {
  const { stationId, roots, ...settings } = input;
  const body = { ...settings, ...(roots.length && { roots: roots as [string, ...string[]] }) };
  return done(call("configureStation", { params: { station: stationId }, body }));
}

/** Adds a station and answers with its install command, which holds its token. Empty optional fields are left out. */
export async function add(input: { name: string; orgId: string; startDir: string; claudeCommand: string; claudeConfigDir: string }) {
  return done(call("addStation", { body: { ...given(input), name: input.name } }), r => ({ name: r.station.name, install: r.install }));
}
