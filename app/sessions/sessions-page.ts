// What the Stations pages read from the hub before they show (#316): the person's stations and sessions (one station's, on its tab), their
// agents for Start session, the workspaces a session's agent can join, and the organizations they may add a station to.
import { useEffect, useState } from "react";
import { call, pick } from "@/client/hub";
import type { SessionsList, WorkspaceChoices } from "@/client/types";

/** What SessionsView starts from. */
export type SessionsRead = {
  initial: SessionsList;
  agents: { id: string; name: string; workspaces: string[] }[];
  choices: WorkspaceChoices;
  orgs: { id: string; name: string }[];
};

/** Everything, or one station's (`station`, its name or id); null when that station is not the person's. */
export async function readSessionsPage(station?: string): Promise<SessionsRead | null> {
  const [list, agents, orgs, choices] = await Promise.all([
    call("listSessions", { query: station ? { station } : {} }),
    call("listMyAgents"),
    call("listOrganizations"),
    call("listWorkspaceChoices"),
  ]);
  if (station && !(list.ok && list.value.stations[0])) {
    return null;
  }
  return {
    initial: pick(list, v => v, { stations: [], sessions: [] }),
    agents: pick(agents, v => v.agents.map(a => ({ id: a.id, name: a.name, workspaces: a.workspaces.map(w => w.workspaceId) })), []),
    choices: pick(choices, v => v, { workspaces: [], defaults: [] }),
    orgs: pick(orgs, v => v.organizations.filter(o => o.role === "admin").map(o => ({ id: o.id, name: o.name })), []),
  };
}

/** The page's read: undefined while reading, null for a station that is not the person's. */
export function useSessionsPage(station?: string): SessionsRead | null | undefined {
  const [read, setRead] = useState<SessionsRead | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void readSessionsPage(station).then(r => live && setRead(r));
    return () => {
      live = false;
    };
  }, [station]);
  return read;
}
