// What a driven session's tab reads from the hub before it shows (#222, #286, #316): the session's state, the agent it works as and that
// agent's workspaces, the workspaces it can join, what its station offers to load (#338), and what the agent running it takes (#443).
import { useEffect, useState } from "react";
import { call } from "@/client/hub";
import type { CodingAgent, SessionStateView, WorkspaceChoices } from "@/client/types";
import { hasOffer, type Offer } from "../../selection";

/** What SessionPage starts from. */
export type DrivenRead = {
  state: SessionStateView;
  agent: string | null;
  places: { id: string; name: string }[];
  choices: WorkspaceChoices["workspaces"];
  /** Whether it is archived (#337): its conversation shows read only, with Resume. */
  archived: boolean;
  /** The connectors and plugins its station offers, to choose from again on a reload; null when it offers none, or its agent takes none. */
  offer: Offer | null;
  /** The agent running it as its station offers it (#443): whether it takes Remote Control and connectors; null when the station doesn't say. */
  codingAgent: CodingAgent | null;
  /** The task Spanwire started the session for (Spanwire #477), and who posted it; null for every other session. */
  task: { path: string; poster: { name: string; person: string } | null } | null;
  /** The agent that started the session for its person (Spanwire #289); null for every other session. */
  startedBy: { name: string; person: string } | null;
};

/** The session on the station (names or ids); null when it is not one the person directs. */
export async function readDrivenPage(station: string, session: string): Promise<DrivenRead | null> {
  const r = await call("getSessionState", { params: { session }, query: { station } });
  if (!r.ok) {
    return null;
  }
  const at = r.value.session;
  const [fleet, choices] = await Promise.all([call("listSessions", { query: { station: at.stationId } }), call("listWorkspaceChoices")]);
  const x = fleet.ok ? fleet.value.sessions.find(y => y.sessionId === at.sessionId) : undefined;
  const host = fleet.ok ? fleet.value.stations.find(s => s.id === at.stationId)?.host : undefined;
  const codingAgent = host?.agents.find(a => a.id === at.codingAgent.id) ?? null;
  const offer = hasOffer(host) && codingAgent?.connectors !== false ? { connectors: host.connectors, plugins: host.plugins } : null;
  return {
    state: r.value,
    agent: x?.agent ?? null,
    places: x?.agentWorkspaces ?? [],
    choices: choices.ok ? choices.value.workspaces : [],
    offer,
    codingAgent,
    archived: x?.archived ?? false,
    task: x?.task ?? null,
    startedBy: x?.startedBy ?? null,
  };
}

/** The page's read: undefined while reading, null for a session the person doesn't direct. */
export function useDrivenPage(station: string, session: string): DrivenRead | null | undefined {
  const [read, setRead] = useState<DrivenRead | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    readDrivenPage(station, session).then(r => live && setRead(r));
    return () => {
      live = false;
    };
  }, [station, session]);
  return read;
}
