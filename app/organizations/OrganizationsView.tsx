import type { Language } from "@/client/language";
import type { Invite, Org, OrgMember } from "@/client/types";
import { ActionForm } from "@/components/ActionForm";
import { copyFor, type Copy } from "@/components/copy";
import type { FormAction } from "@/components/ActionForm";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon, NAV_ICONS } from "@/components/icons";
import { Workbench } from "@/components/shell/AppShell";
import { AppShell } from "@/components/shell/Shell";
import { LinkedRow } from "@/components/shell/LinkedRow";
import { NothingSelected, RowLink } from "@/components/shell/TableBits";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useOrganizations } from "./organizations";

const LABEL = "tabular-nums text-label font-medium tracking-[0.04em] text-faint";

/** A role in words. */
function roleName(role: string, t: Copy): string {
  return role === "admin" ? t.workspacesPage.admin : t.workspacesPage.member;
}

/** The Organizations page's address with the selected one. */
function orgsHref(oid?: string): string {
  return oid ? `/organizations?id=${oid}` : "/organizations";
}

/** Making another organization, above the table. */
function NewOrg({ t, makeOrg }: { t: Copy; makeOrg: FormAction }) {
  const p = t.orgsPage;
  return (
    <section aria-label={p.newOrg} className="rounded-2xl border border-border bg-card px-4 py-3">
      <ActionForm action={makeOrg} submit={p.create} icon="add" failed={t.failed}>
        <input type="hidden" name="done" value={p.created} />
        <Label className="w-64">
          {p.orgName}
          <Input name="name" required maxLength={100} />
        </Label>
      </ActionForm>
    </section>
  );
}

/** The organizations as a table: name, the person's role, workspaces and members. */
function OrgsTable({ orgs, id, t }: { orgs: Org[]; id?: string; t: Copy }) {
  const p = t.orgsPage;
  return (
    <div className="@container rounded-2xl border border-border bg-card">
      <Table data-testid="organizations">
        <TableHeader>
          <TableRow>
            <TableHead>{p.colName}</TableHead>
            <TableHead>{p.colRole}</TableHead>
            <TableHead className="@max-md:hidden">{p.colWorkspaces}</TableHead>
            <TableHead className="@max-md:hidden">{p.colMembers}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {orgs.map(o => (
            <OrgRow key={o.id} o={o} current={o.id === id} t={t} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function OrgRow({ o, current, t }: { o: Org; current: boolean; t: Copy }) {
  return (
    <LinkedRow data-state={current ? "selected" : undefined}>
      <TableCell>
        <span className="flex items-baseline gap-2">
          <Icon icon={NAV_ICONS.organizations} className="text-muted-foreground" />
          <RowLink href={orgsHref(o.id)} current={current}>
            {o.name}
          </RowLink>
        </span>
      </TableCell>
      <TableCell className="text-muted-foreground">{roleName(o.role, t)}</TableCell>
      <TableCell className="tabular-nums @max-md:hidden">{o.workspaces}</TableCell>
      <TableCell className="tabular-nums @max-md:hidden">{o.members}</TableCell>
    </LinkedRow>
  );
}

/** The invites the person sent that are not yet taken, each with a way to withdraw it. */
function PendingInvites({ invites, t, withdrawInvite }: { invites: Invite[]; t: Copy; withdrawInvite: FormAction }) {
  const p = t.orgsPage;
  return (
    <section aria-labelledby="pending-h" className="grid gap-2">
      <h2 id="pending-h" className="text-[0.9375rem] font-semibold">
        {p.pending}
      </h2>
      {invites.length ? (
        <ul className="divide-y divide-grid rounded-2xl border border-border bg-card">
          {invites.map(inv => (
            <li key={inv.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2 text-sm">
              <span className="flex flex-wrap items-baseline gap-1.5 tabular-nums text-data">
                {inv.email}
                <Icon icon={ACTION_ICONS.to} className="text-signal" />
                {inv.to}
                <Badge variant="outline">{roleName(inv.role, t)}</Badge>
              </span>
              <ActionForm action={withdrawInvite} submit={p.withdraw} failed={t.failed} danger>
                <input type="hidden" name="inviteId" value={inv.id} />
                <input type="hidden" name="done" value={p.withdrawn} />
              </ActionForm>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{p.noPending}</p>
      )}
    </section>
  );
}

/**
 * The person's organizations (ADR 0019, ADR 0020, ADR 0048): one row each, the selected one in the inspector with its members and invites
 * by address, the pending invites below, and making another above.
 */
export function OrganizationsView({ lang }: { lang: Language }) {
  const t = copyFor(lang);
  const { id, orgs, invites, chosen, members, actions } = useOrganizations(t);
  const inspector = chosen ? <OrgInspector o={chosen} members={members} t={t} invite={actions.invite} /> : <NothingSelected text={t.shell.inspectorEmpty} />;
  return (
    <AppShell lang={lang} place={{ here: t.nav.organizations }}>
      <Workbench
        icon={NAV_ICONS.organizations}
        title={t.nav.organizations}
        intro={t.orgsPage.intro}
        inspector={inspector}
        inspectorTitle={t.orgsPage.inspectorTitle}
        selected={!!chosen}
        closeHref={orgsHref()}
        closeLabel={t.grid.close}
      >
        <NewOrg t={t} makeOrg={actions.makeOrg} />
        <OrgsTable orgs={orgs} id={id} t={t} />
        <PendingInvites invites={invites} t={t} withdrawInvite={actions.withdraw} />
      </Workbench>
    </AppShell>
  );
}

/** Inviting someone to the organization by address, as a member or an admin. */
function InviteForm({ orgId, t, inviteSomeone }: { orgId: string; t: Copy; inviteSomeone: FormAction }) {
  const p = t.orgsPage;
  return (
    <div className="border-t border-border pt-3">
      <ActionForm action={inviteSomeone} submit={p.invite} icon="send" failed={t.failed} className="grid gap-2">
        <input type="hidden" name="orgId" value={orgId} />
        <input type="hidden" name="done" value={p.invited} />
        <Label>
          {p.email}
          <Input name="email" type="email" required />
        </Label>
        <Label>
          {p.roleLabel}
          <NativeSelect name="role">
            <NativeSelectOption value="member">{t.workspacesPage.member}</NativeSelectOption>
            <NativeSelectOption value="admin">{t.workspacesPage.admin}</NativeSelectOption>
          </NativeSelect>
        </Label>
      </ActionForm>
    </div>
  );
}

/** The selected organization: the person's role, its workspaces and members, and inviting someone when the person is an admin. */
function OrgInspector({ o, members, t, invite }: { o: Org; members: OrgMember[]; t: Copy; invite: FormAction }) {
  const p = t.orgsPage;
  return (
    <div className="flex flex-col gap-4" data-testid="inspector">
      <div>
        <p className="pb-1.5 tabular-nums text-label font-medium tracking-[0.08em] text-faint uppercase">{p.colName}</p>
        <h2 className="text-base leading-tight font-semibold break-words">{o.name}</h2>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Badge variant="outline">{`${p.role}: ${roleName(o.role, t)}`}</Badge>
          <Badge variant="neutral">{fill(p.workspacesCount, { n: o.workspaces })}</Badge>
        </div>
      </div>
      <div className="grid gap-1 text-sm">
        <span className={LABEL}>{p.members}</span>
        <ul className="grid gap-1">
          {members.map(m => (
            <li key={m.personId} className="tabular-nums text-data">
              {m.handle} <span className="text-muted-foreground">{`${roleName(m.role, t)}${m.you ? ` · ${p.you}` : ""}`}</span>
            </li>
          ))}
        </ul>
      </div>
      {o.role === "admin" && <InviteForm orgId={o.id} t={t} inviteSomeone={invite} />}
    </div>
  );
}
