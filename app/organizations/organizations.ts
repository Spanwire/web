// The Organizations page's hook (ADR 0019, ADR 0048, #316): the person's organizations and pending invites, the selected one's members,
// and making one, inviting and withdrawing an invite, each reading the page again.
import { useSearchParams } from "@/client/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { call, pick } from "@/client/hub";
import type { Invite, Org, OrgMember } from "@/client/types";
import type { FormAction } from "@/components/ActionForm";
import type { Copy } from "@/components/copy";
import { field, hubAction } from "@/components/hub-action";
import { useListed } from "@/components/use-listed";

/** What the page shows and does. */
export type Organizations = {
  id?: string;
  orgs: Org[];
  invites: Invite[];
  chosen: Org | null;
  members: OrgMember[];
  actions: { makeOrg: FormAction; invite: FormAction; withdraw: FormAction };
};

/** The invite a form asks for: by address, as a member or an admin, to an organization or a workspace. */
export function inviteOf(form: FormData) {
  const where = field(form, "orgId") ? { orgId: field(form, "orgId") } : { workspaceId: field(form, "workspaceId") };
  return { email: field(form, "email").trim().toLowerCase(), role: field(form, "role") === "admin" ? ("admin" as const) : ("member" as const), ...where };
}

/** The forms' actions, each calling `after` when the hub took it. */
export function orgActions(t: Copy, after: () => void): Organizations["actions"] {
  return {
    makeOrg: hubAction(t, form => call("createOrganization", { body: { name: field(form, "name").trim() } }), after),
    invite: hubAction(t, form => call("invite", { body: inviteOf(form) }), after),
    withdraw: hubAction(t, form => call("cancelInvite", { params: { inviteId: field(form, "inviteId") } }), after),
  };
}

const readMembers = async (orgId: string): Promise<OrgMember[]> => pick(await call("listOrganizationMembers", { params: { orgId } }), v => v.members, []);

/** The page's state from the hub, the selected organization from the address. */
export function useOrganizations(t: Copy): Organizations {
  const id = useSearchParams().get("id") ?? undefined;
  const [lists, setLists] = useState<{ orgs: Org[]; invites: Invite[] }>({ orgs: [], invites: [] });
  const [round, setRound] = useState(0);
  const again = useCallback(() => setRound(n => n + 1), []);
  useEffect(() => {
    let live = true;
    void Promise.all([call("listOrganizations"), call("listInvites")]).then(
      ([o, i]) => live && setLists({ orgs: pick(o, v => v.organizations, []), invites: pick(i, v => v.invites, []) }),
    );
    return () => {
      live = false;
    };
  }, [round]);
  const chosen = lists.orgs.find(o => o.id === id) ?? null;
  const chosenId = chosen?.id;
  const members = useListed(chosenId, round, readMembers);
  const actions = useMemo(() => orgActions(t, again), [t, again]);
  return { id, ...lists, chosen, members, actions };
}
