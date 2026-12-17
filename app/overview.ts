// The overview's hook (ADR 0048, #316): the workspace in ?workspace= or the person's first, as the Grid shows it, with the person's own
// agents, the members and the stations online, and what the inspector's forms do. The grid starts from the workspace stream's first view;
// the Grid follows the stream from there.
import { useSearchParams } from "@/client/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { call, once, pick } from "@/client/hub";
import type { MyAgent, Workspace, WorkspaceGrid, WorkspaceMember } from "@/client/types";
import type { Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { field, hubAction } from "@/components/hub-action";
import type { InspectorActions, OwnAgent } from "@/components/grid/Inspector";

/** How many minutes back the key figures count activity (backend ACTIVITY_MINUTES). */
export const ACTIVITY_MINUTES = 30;

/** What the Grid shows of one workspace besides the copy. */
export type Shown = { initial: WorkspaceGrid; own: OwnAgent[]; members: WorkspaceMember[]; stations: { online: number; total: number } };

/** The page: still reading, no workspace to show, or the workspace and what the Grid shows of it. */
export type Overview = { state: "reading" } | { state: "none" } | { state: "shown"; chosen: Workspace; shown: Shown };

/** One of the person's agents as the inspector needs it: token prefix, workspaces and session. */
export function ownAgent(a: MyAgent, t: Copy): OwnAgent {
  const token = a.token ? `sw_${a.token.prefix}…` : null;
  const session = a.session ? fill(t.grid.boundTo, { session: a.session.sessionId.slice(0, 8), station: a.session.station }) : null;
  return { id: a.id, token, workspaces: a.workspaces.map(m => m.workspace), session };
}

/** The workspace `asked` for, else the first, with what the Grid shows of it. */
export async function readOverview(asked: string | null, t: Copy): Promise<Overview> {
  const w = await call("listWorkspaces");
  const workspaces = w.ok ? w.value.workspaces : [];
  const chosen = workspaces.find(x => x.id === asked) ?? workspaces[0];
  if (!chosen) {
    return { state: "none" };
  }
  const [initial, sessions, mine, members] = await Promise.all([
    once("/api/live/workspace", "workspace", { id: chosen.id }),
    call("listSessions"),
    call("listMyAgents"),
    call("listWorkspaceMembers", { params: { workspaceId: chosen.id } }),
  ]);
  const stations = pick(sessions, v => v.stations, []);
  return {
    state: "shown",
    chosen,
    shown: {
      initial,
      own: pick(mine, v => v.agents.map(a => ownAgent(a, t)), []),
      members: pick(members, v => v.members, []),
      stations: { online: stations.filter(s => s.online).length, total: stations.length },
    },
  };
}

/** What the inspector's forms do: write as oneself, and make a new token or revoke an agent's, reading the agents again (`after`). */
export function overviewActions(t: Copy, after: () => void): InspectorActions {
  const nothing = () => {};
  const agentId = (form: FormData) => ({ agentId: field(form, "agentId") });
  return {
    send: hubAction(
      t,
      form => {
        const to = field(form, "to")
          .split(",")
          .map(s => s.trim())
          .filter(Boolean);
        const workspace = field(form, "workspace");
        const recipients = to.length === 1 ? to[0]! : (to as [string, ...string[]]);
        return call("sendMessage", { body: { to: recipients, text: field(form, "text"), ...(workspace && { workspace }) } });
      },
      nothing,
      (r, form) => ({ ok: true, note: `${field(form, "sent")} ${r.workspace.name}` }),
    ),
    rotate: hubAction(
      t,
      form => call("regenerateAgentToken", { params: agentId(form) }),
      after,
      r => ({ ok: true, secret: r.token }),
    ),
    revoke: hubAction(t, form => call("revokeAgentToken", { params: agentId(form) }), after),
  };
}

/** The overview's state from the hub, for the workspace the address names. */
export function useOverview(t: Copy): Overview & { actions: InspectorActions } {
  const asked = useSearchParams().get("workspace");
  const [read, setRead] = useState<Overview>({ state: "reading" });
  const [round, setRound] = useState(0);
  const again = useCallback(() => setRound(n => n + 1), []);
  useEffect(() => {
    let live = true;
    void readOverview(asked, t).then(r => live && setRead(r));
    return () => {
      live = false;
    };
  }, [asked, t, round]);
  const actions = useMemo(() => overviewActions(t, again), [t, again]);
  return { ...read, actions };
}
