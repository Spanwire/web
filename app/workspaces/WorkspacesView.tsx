import type { Language } from "@/client/language";
import { useRouter } from "@/client/navigation";
import type { Workspace } from "@/client/types";
import { copyFor, type Copy } from "@/components/copy";
import { Icon, NAV_ICONS } from "@/components/icons";
import { Workbench } from "@/components/shell/AppShell";
import { NoWorkspaceCard } from "@/components/shell/NoWorkspaceCard";
import { AppShell } from "@/components/shell/Shell";
import { FormDialog } from "@/components/shell/FormDialog";
import { LinkedRow } from "@/components/shell/LinkedRow";
import { FilterField, NothingSelected, RowLink } from "@/components/shell/TableBits";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NewWorkspace } from "../NewWorkspace";
import { OtherCompany, roleName, WorkspaceInspector, type InspectorForms, type WorkspaceAgent } from "./WorkspaceInspector";
import { useWorkspaces, type Listing } from "./workspaces";

/** The Workspaces page's address with the filter and the selected workspace; with neither, the address alone. */
function workspacesHref(q: string, wid?: string): string {
  const search = new URLSearchParams({ ...(q ? { q } : {}), ...(wid ? { id: wid } : {}) }).toString();
  return search ? `/workspaces?${search}` : "/workspaces";
}

/** The workspaces as a table, or why the filter shows none of them (the page shows the card where there are none at all). */
type TableProps = { shown: Workspace[]; id?: string; q: string; listing: Listing; t: Copy };

function WorkspacesTable({ shown, id, q, listing, t }: TableProps) {
  if (!shown.length) {
    return <p className="text-sm text-muted-foreground">{t.shell.noMatch}</p>;
  }
  return (
    <div className="rounded-2xl border border-border bg-card">
      <Table data-testid="workspaces">
        <WorkspacesHead t={t} />
        <TableBody>
          {shown.map(w => (
            <WorkspaceRow key={w.id} w={w} current={w.id === id} href={workspacesHref(q, w.id)} listing={listing} t={t} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function WorkspacesHead({ t }: { t: Copy }) {
  const p = t.workspacesPage;
  return (
    <TableHeader>
      <TableRow>
        <TableHead>{p.colName}</TableHead>
        <TableHead className="max-nav:hidden">{p.colOrg}</TableHead>
        <TableHead>{p.colRole}</TableHead>
        <TableHead>{p.colAgents}</TableHead>
        <TableHead className="max-nav:hidden">{p.colPeople}</TableHead>
        <TableHead className="max-nav:hidden">{p.colUnread}</TableHead>
      </TableRow>
    </TableHeader>
  );
}

function WorkspaceRow({ w, current, href, listing, t }: { w: Workspace; current: boolean; href: string; listing: Listing; t: Copy }) {
  return (
    <LinkedRow data-state={current ? "selected" : undefined}>
      <TableCell>
        <span className="flex flex-wrap items-baseline gap-2">
          <Icon icon={NAV_ICONS.workspaces} className="text-muted-foreground" />
          <RowLink href={href} current={current}>
            {w.name}
          </RowLink>
          {w.restricted && <Badge variant="neutral">{t.workspacesPage.restricted}</Badge>}
          {listing.shared.includes(w.id) && <OtherCompany t={t} />}
        </span>
      </TableCell>
      <TableCell className="tabular-nums text-muted-foreground max-nav:hidden">{w.org}</TableCell>
      <TableCell className="text-muted-foreground">{roleName(w.role, t)}</TableCell>
      <TableCell className="tabular-nums">{listing.counts[w.id] ?? 0}</TableCell>
      <TableCell className="tabular-nums max-nav:hidden">{listing.members.get(w.id)?.length ?? 0}</TableCell>
      <TableCell className="max-nav:hidden">
        {w.unread ? (
          <Badge variant="warning" dot>
            {t.unreadCount(w.unread)}
          </Badge>
        ) : (
          <span className="tabular-nums text-faint">{t.unreadCount(0)}</span>
        )}
      </TableCell>
    </LinkedRow>
  );
}

type InspectorChoice = { chosen: Workspace | null; listing: Listing; agents: WorkspaceAgent[]; forms: InspectorForms; t: Copy };

/** The selected workspace in the inspector with its agents and people, or that none is selected. */
function Inspector({ chosen, listing, agents, forms, t }: InspectorChoice) {
  if (!chosen) {
    return <NothingSelected text={t.shell.inspectorEmpty} />;
  }
  const members = listing.members.get(chosen.id) ?? [];
  return <WorkspaceInspector w={chosen} t={t} shared={listing.shared.includes(chosen.id)} agents={agents} members={members} forms={forms} />;
}

/**
 * The workspaces the person reaches (ADR 0013, ADR 0048): one row each, the selected one in the inspector with who is in it (agents and
 * people), sharing it, and deleting it by typing its name. Where there is none at all, the one empty Workspaces card (#64), and no
 * filter over nothing.
 */
export function WorkspacesView({ lang }: { lang: Language }) {
  const t = copyFor(lang);
  const router = useRouter();
  const { id, q, make, loaded, workspaces, shown, orgs, listing, chosen, agents, actions } = useWorkspaces(t);
  const newCopy = { workspaceName: t.workspaceName, organization: t.organization, newWorkspace: t.newWorkspace, failed: t.failed };
  const inspector = <Inspector chosen={chosen} listing={listing} agents={agents} forms={actions} t={t} />;
  return (
    <AppShell lang={lang} place={{ nav: "workspaces", here: t.workspaces }}>
      <Workbench
        icon={NAV_ICONS.workspaces}
        title={t.workspaces}
        area
        intro={t.workspacesPage.intro}
        actions={
          <FormDialog
            label={t.newWorkspace}
            open={make === "workspace"}
            onOpenChange={open => {
              // The dialog came from the address (`?new=workspace`): take it back out when it closes, so the way in works again (#64).
              if (!open && make === "workspace") {
                router.replace(workspacesHref(q, id));
              }
            }}
          >
            <NewWorkspace t={newCopy} orgs={orgs.map(o => ({ id: o.id, name: o.name }))} make={actions.make} />
          </FormDialog>
        }
        inspector={inspector}
        inspectorTitle={t.workspacesPage.inspectorTitle}
        selected={!!chosen}
        closeHref={workspacesHref(q)}
        closeLabel={t.grid.close}
      >
        {workspaces.length ? (
          <>
            <FilterField value={q} label={t.shell.filter} placeholder={t.shell.filterPlaceholder} clear={t.shell.clearFilter} clearHref="/workspaces" />
            <WorkspacesTable shown={shown} id={id} q={q} listing={listing} t={t} />
          </>
        ) : (
          loaded && <NoWorkspaceCard t={t} />
        )}
      </Workbench>
    </AppShell>
  );
}
