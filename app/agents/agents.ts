// The Agents page's hook (ADR 0045, ADR 0059, #287, #316): the person's agents in the sort the address or their last pick names, the
// workspaces to put one in, what the address asks to see, and what the page's forms do, each reading the page again.
import { useSearchParams } from "@/client/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AGENT_SHOWS, AGENT_SORTS, shows, type AgentShow, type AgentSort } from "@/client/agent-order";
import { call } from "@/client/hub";
import type { MyAgent, Workspace } from "@/client/types";
import type { FormAction } from "@/components/ActionForm";
import type { Copy } from "@/components/copy";
import { hubRefusalText } from "@/components/failure";
import { field, hubAction } from "@/components/hub-action";

/** What making an agent answered: its name and its token, shown once, or the error. */
export type AgentMade = { ok: true; name: string; token: string } | { ok: false; error: string } | null;

/** What the list's address carries (#287): the search, the sort and which agents to show. */
export type View = { q: string; sort?: AgentSort; show: AgentShow };

/** What the agent's forms do. */
export type AgentForms = { newToken: FormAction; revokeToken: FormAction; remove: FormAction; join: FormAction; leave: FormAction; unbind: FormAction };

/** The Agents page's address with the view and the selected agent. */
export function agentsHref(view: View, agentId?: string): string {
  const { q, sort, show } = view;
  return `/agents?${new URLSearchParams({ ...(q ? { q } : {}), ...(sort ? { sort } : {}), ...(show !== "all" ? { show } : {}), ...(agentId ? { id: agentId } : {}) })}`;
}

/** The view the address asks for: a sort or a filter it doesn't know is left out. */
export function viewOf(params: URLSearchParams): View {
  return {
    q: params.get("q") ?? "",
    sort: AGENT_SORTS.find(s => s === params.get("sort")),
    show: AGENT_SHOWS.find(s => s === params.get("show")) ?? "all",
  };
}

/** The agents whose name, kind, label or workspaces contain the filter, among those `show` keeps. */
export function filtered(agents: MyAgent[], view: View): MyAgent[] {
  const needle = view.q.trim().toLowerCase();
  const found = (a: MyAgent) => [a.name, a.kind, a.label ?? "", ...a.workspaces.map(w => w.workspace)].some(x => x.toLowerCase().includes(needle));
  return agents.filter(a => (!needle || found(a)) && shows(a, view.show));
}

/** The forms over one agent (its id in the form's `agentId`), each calling `after` when the hub took it. */
export function agentForms(t: Copy, after: () => void): AgentForms {
  const agentId = (form: FormData) => ({ agentId: field(form, "agentId") });
  const inWorkspace = (form: FormData) => ({ ...agentId(form), workspaceId: field(form, "workspaceId") });
  return {
    newToken: hubAction(
      t,
      form => call("regenerateAgentToken", { params: agentId(form) }),
      after,
      r => ({ ok: true, secret: r.token }),
    ),
    revokeToken: hubAction(t, form => call("revokeAgentToken", { params: agentId(form) }), after),
    remove: hubAction(t, form => call("deleteAgent", { params: agentId(form) }), after),
    join: hubAction(
      t,
      form => call("addAgentToWorkspace", { params: { workspaceId: field(form, "workspaceId") }, body: { agent: field(form, "agentId") } }),
      after,
    ),
    leave: hubAction(t, form => call("removeAgentFromWorkspace", { params: inWorkspace(form) }), after),
    unbind: hubAction(t, form => call("unbindAgent", { params: agentId(form) }), after),
  };
}

/** Makes an agent, in a workspace when one is picked; its token is shown once. */
export function makeAgent(t: Copy, after: () => void) {
  return async (_previous: AgentMade, form: FormData): Promise<AgentMade> => {
    const workspaceId = field(form, "workspaceId") || undefined;
    const r = await call("createAgent", { body: { name: field(form, "name").trim(), ...(workspaceId && { workspaceId }) } });
    if (!r.ok) {
      return { ok: false, error: hubRefusalText(t, r) };
    }
    after();
    return { ok: true, name: r.value.agent.name, token: r.value.token };
  };
}

/** Remembers the sort the person picked (#287). */
export async function rememberSort(sort: AgentSort): Promise<void> {
  await call("setAgentsSort", { body: { sort } });
}

type Read = { agents: MyAgent[]; sort: AgentSort; workspaces: Workspace[] };

/** The page's state from the hub; the view, the selected agent and the open dialog from the address. */
export function useAgents(t: Copy) {
  const params = useSearchParams();
  const view = viewOf(params);
  const [read, setRead] = useState<Read>({ agents: [], sort: view.sort ?? "recent", workspaces: [] });
  const [round, setRound] = useState(0);
  const again = useCallback(() => setRound(n => n + 1), []);
  const asked = view.sort;
  useEffect(() => {
    let live = true;
    void Promise.all([call("listMyAgents", { query: asked ? { sort: asked } : {} }), call("listWorkspaces")]).then(([a, w]) => {
      if (live && a.ok) {
        setRead({ agents: a.value.agents, sort: a.value.sort, workspaces: w.ok ? w.value.workspaces : [] });
      }
    });
    return () => {
      live = false;
    };
  }, [asked, round]);
  const forms = useMemo(() => agentForms(t, again), [t, again]);
  const make = useMemo(() => makeAgent(t, again), [t, again]);
  const chosen = read.agents.find(a => a.id === params.get("id")) ?? null;
  return { view, ...read, chosen, opened: params.get("new"), forms, make, again };
}
