// The agents a station offers its driven sessions (#443): Claude Code, and on a station set up for it Qwen Code. Each entry says the
// agent's modes, its model where the station sets one, and whether it takes Remote Control and connectors; a station that reports none
// offers Claude Code alone, with modes [] (not reported: the form keeps its own list). The model and where it runs are the station's
// settings: the page only shows them (V13).
import type { CodingAgent, StationView } from "@/client/types";
import { fill } from "@/components/fill";
import type { Drive } from "./DrivenFields";

/** The agent a session runs when the start names none. */
export const CLAUDE_CODE = "claude-code";

/** The agents a station offers; none for a station without a host (offline, or presence only). */
export const agentsOf = (station: StationView | null | undefined): CodingAgent[] => station?.host?.agents ?? [];

/** The agent a start runs: the one picked while the station offers it, else Claude Code, else the station's first. */
export function chosenOf(agents: CodingAgent[], picked: string | null): CodingAgent | null {
  return agents.find(a => a.id === picked) ?? agents.find(a => a.id === CLAUDE_CODE) ?? agents[0] ?? null;
}

/** A session's agent as its station offers it; undefined when the station isn't listed or doesn't report the agent. */
export function entryOf(stations: StationView[], stationId: string, agentId: string | undefined): CodingAgent | undefined {
  return agentsOf(stations.find(s => s.id === stationId)).find(a => a.id === agentId);
}

/** The words for an agent with its model. */
export type AgentWords = { agentModel: string };

/** A session's agent and model in words: "Qwen Code · qwen4-35b-a3b", or the agent alone while its model is the agent's own choice. */
export function agentText(agent: { name: string } | undefined, model: string | null | undefined, w: AgentWords): string {
  if (!agent) {
    return "";
  }
  return model ? fill(w.agentModel, { agent: agent.name, model }) : agent.name;
}

/** Whether the mode lets the agent edit and run commands without asking first: Qwen Code's Auto. */
export const runsUnasked = (agentId: string | undefined, mode: string): boolean => agentId === "qwen-code" && mode === "auto";

/** A mode's name in a switch: Qwen Code's Auto carries its warning in the name, so it is read before it is chosen (a native option holds one line). */
export function modeName(agentId: string | undefined, mode: { id: string; name?: string }, w: { unaskedMode: string }): string {
  const name = mode.name || mode.id;
  return runsUnasked(agentId, mode.id) ? `${name} – ${w.unaskedMode}` : name;
}

/** The mode a start runs in: the one chosen, else the agent's default, else the station's. */
export function modeOf(drive: Drive, agent: CodingAgent | null | undefined, stationDefault: string | undefined): string {
  return drive.mode || agent?.defaultMode || stationDefault || "auto";
}

/** The drive as a newly picked agent starts: driven, in that agent's default mode, Remote Control as the station sets it. */
export const freshDrive = (drive: Drive): Drive => ({ ...drive, driven: true, mode: "", remoteControl: null });

/**
 * What a start sends for the agent: only what its entry takes. Another agent than Claude Code runs only driven; a mode it doesn't offer, Remote
 * Control where it takes none and a connector choice where it takes none are left out (the hub would refuse them).
 */
export function driveFor(drive: Drive, agent: CodingAgent | null): Drive {
  if (!agent) {
    return drive;
  }
  const sent: Drive = { ...drive, driven: drive.driven || agent.id !== CLAUDE_CODE };
  if (agent.modes.length && !agent.modes.some(m => m.id === drive.mode)) {
    sent.mode = "";
  }
  if (!agent.remoteControl) {
    sent.remoteControl = null;
  }
  if (!agent.connectors) {
    sent.selection = undefined;
  }
  return sent;
}

/** The agent a start names: none for Claude Code, the default, or a background start, which only Claude Code runs. */
export function codingAgentArg(drive: Drive | null, agent: CodingAgent | null): { codingAgent?: string } {
  if (!drive?.driven || !agent || agent.id === CLAUDE_CODE) {
    return {};
  }
  return { codingAgent: agent.id };
}
