// What a driven session's tab reads from the hub before it shows (#222, #286, #316): the session's state, the agent it works as and that
// agent's workspaces, and the workspaces it can join.
import { useEffect, useState } from "react";
import { call } from "@/client/hub";
import type { SessionStateView, WorkspaceChoices } from "@/client/types";

/** What SessionPage starts from. */
export type DrivenRead = {
  state: SessionStateView;
  agent: string | null;
  places: { id: string; name: string }[];
  choices: WorkspaceChoices["workspaces"];
  /** Whether it is archived (#337): its conversation shows read only, with Resume. */
  archived: boolean;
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
  return {
    state: r.value,
    agent: x?.agent ?? null,
    places: x?.agentWorkspaces ?? [],
    choices: choices.ok ? choices.value.workspaces : [],
    archived: x?.archived ?? false,
  };
}

/** The page's read: undefined while reading, null for a session the person doesn't direct. */
export function useDrivenPage(station: string, session: string): DrivenRead | null | undefined {
  const [read, setRead] = useState<DrivenRead | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void readDrivenPage(station, session).then(r => live && setRead(r));
    return () => {
      live = false;
    };
  }, [station, session]);
  return read;
}
