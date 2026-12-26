// The Workspaces page's hook (ADR 0013, ADR 0048, #316): the workspaces the person reaches with their marks and people, the organizations
// to make one in, the selected one's agents, and making, inviting and deleting, each reading the page again.
import { useSearchParams } from "@/client/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { call, pick } from "@/client/hub";
import type { Org, Workspace, WorkspaceMember } from "@/client/types";
import type { FormAction } from "@/components/ActionForm";
import type { Copy } from "@/components/copy";
import { hubRefusalText } from "@/components/failure";
import { field, hubAction } from "@/components/hub-action";
import { useListed } from "@/components/use-listed";
import { inviteOf } from "../organizations/organizations";
import type { WorkspaceAgent } from "./WorkspaceInspector";

/** What making a workspace answered: its name, or the error. */
export type WorkspaceMade = { ok: true; name: string } | { ok: false; error: string } | null;

/** Which workspaces someone from another company is in, their agents without person agents, and their people. */
export type Listing = { shared: string[]; counts: Record<string, number>; members: Map<string, WorkspaceMember[]> };

/** What the page's forms do. */
export type WorkspaceActions = { make: (previous: WorkspaceMade, form: FormData) => Promise<WorkspaceMade>; invite: FormAction; remove: FormAction };

type Read = { workspaces: Workspace[]; orgs: Org[]; listing: Listing };

const NOTHING: Read = { workspaces: [], orgs: [], listing: { shared: [], counts: {}, members: new Map() } };

/** The workspaces, the organizations, the marks and each workspace's people. */
export async function readWorkspaces(): Promise<Read> {
  const [w, o, marks] = await Promise.all([call("listWorkspaces"), call("listOrganizations"), call("listWorkspaceMarks")]);
  const workspaces = w.ok ? w.value.workspaces : [];
  const people = await Promise.all(workspaces.map(async x => [x.id, await call("listWorkspaceMembers", { params: { workspaceId: x.id } })] as const));
  const members = new Map(people.map(([id, r]) => [id, r.ok ? r.value.members : []]));
  const { otherCompany = [], agents = {} } = marks.ok ? marks.value : {};
  return { workspaces, orgs: o.ok ? o.value.organizations : [], listing: { shared: otherCompany, counts: agents, members } };
}

/** The forms' actions, each calling `after` when the hub took it. */
export function workspaceActions(t: Copy, after: () => void): WorkspaceActions {
  return {
    make: async (_previous, form) => {
      const r = await call("createWorkspace", { body: { orgId: field(form, "orgId"), name: field(form, "name").trim() } });
      if (!r.ok) {
        return { ok: false, error: hubRefusalText(t, r) };
      }
      after();
      return { ok: true, name: r.value.name };
    },
    invite: hubAction(t, form => call("invite", { body: inviteOf(form) }), after),
    remove: hubAction(
      t,
      form => call("deleteWorkspace", { params: { workspaceId: field(form, "workspaceId") }, query: { confirmName: field(form, "confirmName") } }),
      after,
    ),
  };
}

/** The workspaces whose name or organization holds the filter, all of them without one. */
export function filtered(workspaces: Workspace[], q: string): Workspace[] {
  const needle = q.trim().toLowerCase();
  return needle ? workspaces.filter(w => `${w.name} ${w.org}`.toLowerCase().includes(needle)) : workspaces;
}

const readAgents = async (workspaceId: string): Promise<WorkspaceAgent[]> =>
  pick(await call("listWorkspaceAgents", { params: { workspaceId } }), v => v.agents, []);

/** The page's state from the hub; the filter, the selected workspace and the open dialog from the address, and whether the first read has come. */
export function useWorkspaces(t: Copy) {
  const params = useSearchParams();
  const id = params.get("id") ?? undefined;
  const [read, setRead] = useState<Read>(NOTHING);
  const [loaded, setLoaded] = useState(false);
  const [round, setRound] = useState(0);
  const again = useCallback(() => setRound(n => n + 1), []);
  useEffect(() => {
    let live = true;
    void readWorkspaces().then(r => {
      if (live) {
        setRead(r);
        setLoaded(true);
      }
    });
    return () => {
      live = false;
    };
  }, [round]);
  const chosen = read.workspaces.find(w => w.id === id) ?? null;
  const chosenId = chosen?.id;
  const agents = useListed(chosenId, round, readAgents);
  const actions = useMemo(() => workspaceActions(t, again), [t, again]);
  const q = params.get("q") ?? "";
  return { id, q, make: params.get("new"), loaded, ...read, shown: filtered(read.workspaces, q), chosen, agents, actions };
}
