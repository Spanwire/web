// The Workspaces page's inspector (WorkspacesView.tsx): the selected workspace, who is in it, sharing it, and deleting it by typing its name.
import Link from "@/components/Link";
import type { Workspace } from "@/client/types";
import { ActionForm, type FormAction } from "@/components/ActionForm";
import type { Copy } from "@/components/copy";
import { ACTION_ICONS, Icon, MARK_ICONS } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

const LABEL = "tabular-nums text-label font-medium tracking-[0.04em] text-faint";

/** An agent in the workspace, with whose it is. */
export type WorkspaceAgent = { id: string; name: string; person: string };
/** A person in the workspace: their role, and whether they are in it directly rather than through the organization. */
export type WorkspaceMember = { personId: string; handle: string; role: "admin" | "member"; direct: boolean };

/** A role in words. */
export function roleName(role: string, t: Copy): string {
  return role === "admin" ? t.workspacesPage.admin : t.workspacesPage.member;
}

/** The mark that someone from another company is in the workspace. */
export function OtherCompany({ t }: { t: Copy }) {
  return (
    <Badge variant="warning">
      <Icon icon={MARK_ICONS.otherCompany} />
      {t.shell.otherCompany}
    </Badge>
  );
}

function Head({ w, shared, t }: { w: Workspace; shared: boolean; t: Copy }) {
  const p = t.workspacesPage;
  return (
    <div>
      <p className="pb-1.5 tabular-nums text-label font-medium tracking-[0.08em] text-faint uppercase">{p.colName}</p>
      <h2 className="text-base leading-tight font-semibold break-words">{w.name}</h2>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Badge variant="outline">{`${p.role}: ${roleName(w.role, t)}`}</Badge>
        <Badge variant="neutral">{w.org}</Badge>
        {w.restricted && <Badge variant="neutral">{p.restricted}</Badge>}
        {shared && <OtherCompany t={t} />}
      </div>
    </div>
  );
}

function AgentsIn({ agents, t }: { agents: WorkspaceAgent[]; t: Copy }) {
  const p = t.workspacesPage;
  return (
    <div className="grid gap-1 text-sm">
      <span className={LABEL}>{p.agentsIn}</span>
      {agents.length ? (
        <ul className="grid gap-1">
          {agents.map(a => (
            <li key={a.id} className="tabular-nums text-data">
              {a.name} <span className="text-muted-foreground">{`(${a.person})`}</span>
            </li>
          ))}
        </ul>
      ) : (
        <span className="text-muted-foreground">{p.noAgents}</span>
      )}
    </div>
  );
}

function People({ agents, members, t }: { agents: WorkspaceAgent[]; members: WorkspaceMember[]; t: Copy }) {
  const p = t.workspacesPage;
  return (
    <>
      <AgentsIn agents={agents} t={t} />
      <div className="grid gap-1 text-sm">
        <span className={LABEL}>{p.members}</span>
        <ul className="grid gap-1">
          {members.map(m => (
            <li key={m.personId} className="tabular-nums text-data">
              {m.handle} <span className="text-muted-foreground">{`${roleName(m.role, t)}${m.direct ? ` · ${p.direct}` : ""}`}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

/** Inviting someone to the workspace by address, as a member or an admin. */
function InviteToWorkspace({ workspaceId, t, inviteSomeone }: { workspaceId: string; t: Copy; inviteSomeone: FormAction }) {
  const p = t.workspacesPage;
  return (
    <ActionForm action={inviteSomeone} submit={p.invite} icon="send" failed={t.failed} className="grid gap-2">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="done" value={p.invited} />
      <Label>
        {p.email}
        <Input name="email" type="email" required />
      </Label>
      <Label>
        {p.roleLabel}
        <NativeSelect name="role">
          <NativeSelectOption value="member">{p.member}</NativeSelectOption>
          <NativeSelectOption value="admin">{p.admin}</NativeSelectOption>
        </NativeSelect>
      </Label>
    </ActionForm>
  );
}

/** Deleting the workspace, asked twice and only once its name is typed. */
function DeleteWorkspace({ workspaceId, t, removeWorkspace }: { workspaceId: string; t: Copy; removeWorkspace: FormAction }) {
  const p = t.workspacesPage;
  return (
    <ActionForm
      action={removeWorkspace}
      submit={p.deleteWorkspace}
      icon="delete"
      failed={t.failed}
      confirm={p.deleteConfirm}
      cancel={p.cancel}
      danger
      className="grid gap-2"
    >
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="done" value={p.deleted} />
      <Label>
        {p.typeName}
        <Input name="confirmName" required autoComplete="off" />
      </Label>
    </ActionForm>
  );
}

/** What an admin of the workspace may do here: invite someone, and delete it. */
function AdminForms({ workspaceId, t, forms }: { workspaceId: string; t: Copy; forms: InspectorForms }) {
  return (
    <div className="grid gap-3 border-t border-border pt-3">
      <InviteToWorkspace workspaceId={workspaceId} t={t} inviteSomeone={forms.invite} />
      <DeleteWorkspace workspaceId={workspaceId} t={t} removeWorkspace={forms.remove} />
    </div>
  );
}

/** What an admin's forms do. */
export type InspectorForms = { invite: FormAction; remove: FormAction };

type InspectorProps = { w: Workspace; t: Copy; shared: boolean; agents: WorkspaceAgent[]; members: WorkspaceMember[]; forms: InspectorForms };

/** The selected workspace: its facts, the way into it, who is in it, and for an admin inviting someone and deleting it. */
export function WorkspaceInspector({ w, t, shared, agents, members, forms }: InspectorProps) {
  return (
    <div className="flex flex-col gap-4" data-testid="inspector">
      <Head w={w} shared={shared} t={t} />
      <Button asChild variant="secondary">
        <Link href={`/?workspace=${w.id}`}>
          <Icon icon={ACTION_ICONS.to} />
          {t.workspacesPage.open}
        </Link>
      </Button>
      <People agents={agents} members={members} t={t} />
      {w.role === "admin" && <AdminForms workspaceId={w.id} t={t} forms={forms} />}
    </div>
  );
}
