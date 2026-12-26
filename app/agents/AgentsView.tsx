import { useDates } from "next-app-kit-ui";
import type { Stamp } from "next-app-kit/display";
import Link from "@/components/Link";
import { AGENT_SHOWS, AGENT_SORTS, shows, statusOf, type AgentSort } from "@/client/agent-order";
import type { Language } from "@/client/language";
import type { MyAgent } from "@/client/types";
import { copyFor, type Copy } from "@/components/copy";
import { Icon, kindIcon, NAV_ICONS } from "@/components/icons";
import { Page } from "@/components/shell/AppShell";
import { AppShell } from "@/components/shell/Shell";
import { LinkedRow } from "@/components/shell/LinkedRow";
import { FilterField, RowLink } from "@/components/shell/TableBits";
import { FormDialog } from "@/components/shell/FormDialog";
import { NewAgent } from "../NewAgent";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AgentInspector, STATUS_BADGE } from "./AgentInspector";
import { AgentsSort } from "./AgentsSort";
import { agentsHref, filtered, rememberSort, useAgents, type AgentForms, type View } from "./agents";

const status = (a: MyAgent) => statusOf(a.lastSeenAt);

/** The sort picker and the filter, each filter with how many agents it keeps. */
function ListBar({ agents, view, sort, t }: { agents: MyAgent[]; view: View; sort: AgentSort; t: Copy }) {
  const p = t.agentsPage;
  const hrefs = Object.fromEntries(AGENT_SORTS.map(s => [s, agentsHref({ ...view, sort: s })])) as Record<AgentSort, string>;
  const labels = Object.fromEntries(AGENT_SORTS.map(s => [s, p[`sort_${s}`]])) as Record<AgentSort, string>;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <nav aria-label={p.showLabel} className="flex flex-wrap gap-2">
        {AGENT_SHOWS.map(f => (
          <Button key={f} asChild size="sm" variant={view.show === f ? "default" : "secondary"}>
            <Link href={agentsHref({ ...view, show: f })} aria-current={view.show === f ? "page" : undefined}>
              {p[`show_${f}`]}
              <span className="font-normal">{agents.filter(a => shows(a, f)).length}</span>
            </Link>
          </Button>
        ))}
      </nav>
      <AgentsSort sort={sort} hrefs={hrefs} labels={labels} label={p.sortLabel} remember={rememberSort} />
    </div>
  );
}

/** New agent's strings. */
const newAgentCopy = (t: Copy) => ({
  agentName: t.agentName,
  inWorkspace: t.inWorkspace,
  noWorkspace: t.noWorkspace,
  newAgent: t.newAgent,
  failed: t.failed,
  tokenOnce: t.tokenOnce,
});

type TableProps = { agents: MyAgent[]; shown: MyAgent[]; id?: string; href: (agentId?: string) => string; brief: Stamp; t: Copy };

/** The agents as a table, or why there is none to show. */
function AgentsTable({ agents, shown, id, href, brief, t }: TableProps) {
  const p = t.agentsPage;
  if (!agents.length || !shown.length) {
    return <p className="text-sm text-muted-foreground">{agents.length ? t.shell.noMatch : t.noAgents}</p>;
  }
  return (
    <div className="@container rounded-2xl border border-border bg-card">
      {/* Columns drop by how wide the centre is, not the window: token and kind first, then session, workspaces and last call; the
          inspector has them all. */}
      <Table data-testid="agents">
        <TableHeader>
          <TableRow>
            <TableHead>{p.colName}</TableHead>
            <TableHead>{p.colStatus}</TableHead>
            <TableHead className="@max-4xl:hidden">{p.colKind}</TableHead>
            <TableHead className="@max-xl:hidden">{p.colWorkspaces}</TableHead>
            <TableHead className="@max-2xl:hidden">{p.colSession}</TableHead>
            <TableHead className="@max-md:hidden">{p.colLastCall}</TableHead>
            <TableHead className="@max-4xl:hidden">{p.colToken}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map(a => (
            <AgentRow key={a.id} a={a} current={a.id === id} href={href(a.id)} brief={brief} t={t} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function AgentRow({ a, current, href, brief, t }: { a: MyAgent; current: boolean; href: string; brief: Stamp; t: Copy }) {
  const p = t.agentsPage;
  const s = status(a);
  const muted = "text-muted-foreground";
  const id = "font-mono text-muted-foreground";
  return (
    <LinkedRow data-testid="agent-row" data-state={current ? "selected" : undefined} className="whitespace-nowrap">
      <TableCell>
        <span className="flex items-baseline gap-2">
          <Icon icon={kindIcon(a.kind)} className="text-muted-foreground" />
          <RowLink href={href} current={current}>
            {a.name}
          </RowLink>
        </span>
      </TableCell>
      <TableCell>
        <Badge variant={STATUS_BADGE[s]} dot>
          {t.grid[`status_${s}`]}
        </Badge>
      </TableCell>
      <TableCell className={`${muted} @max-4xl:hidden`}>{a.kind}</TableCell>
      <TableCell className={`max-w-[14rem] truncate ${muted} @max-xl:hidden`}>{a.workspaces.map(w => w.workspace).join(", ") || p.noWorkspaces}</TableCell>
      <TableCell className={`max-w-[12rem] truncate ${muted} @max-2xl:hidden`}>
        {a.session ? `${a.session.station} · ${a.session.sessionId.slice(0, 8)}` : p.noSession}
      </TableCell>
      <TableCell className={`${muted} whitespace-nowrap @max-md:hidden`}>{a.lastSeenAt ? brief(a.lastSeenAt) : t.never}</TableCell>
      <TableCell className={`${a.token ? id : muted} @max-4xl:hidden`}>{a.token ? `sw_${a.token.prefix}…` : t.noToken}</TableCell>
    </LinkedRow>
  );
}

type AgentPageProps = { lang: Language; a: MyAgent; workspaces: { id: string; name: string }[]; forms: AgentForms; again: () => void; t: Copy };

/** One agent on a page of its own, with its token, workspaces and session. */
function AgentPage({ lang, a, workspaces, forms, again, t }: AgentPageProps) {
  const stamp = useDates("long");
  return (
    <AppShell lang={lang} place={{ nav: "agents", here: a.name, agentId: a.id }}>
      <Page icon={NAV_ICONS.agents} title={a.name}>
        <div className="max-w-[640px]">
          <AgentInspector a={a} status={status(a)} t={t} stamp={stamp} workspaces={workspaces} forms={forms} again={again} />
        </div>
      </Page>
    </AppShell>
  );
}

/**
 * The person's agents (ADR 0045, ADR 0059): the place's page is the table of them, filtered, with New agent as its action (a dialog); an
 * agent opens on a page of its own (`?id=`) with its token, workspaces and session.
 */
export function AgentsView({ lang }: { lang: Language }) {
  const t = copyFor(lang);
  const { view, agents, sort, workspaces, chosen, opened, forms, make, again } = useAgents(t);
  const brief = useDates("short");
  const choices = workspaces.map(w => ({ id: w.id, name: w.name }));
  if (chosen) {
    return <AgentPage lang={lang} a={chosen} workspaces={choices} forms={forms} again={again} t={t} />;
  }
  return (
    <AppShell lang={lang} place={{ nav: "agents", here: t.nav.agents }}>
      <Page
        icon={NAV_ICONS.agents}
        title={t.agents}
        area
        intro={t.agentsPage.intro}
        actions={
          <FormDialog label={t.newAgent} open={opened === "agent"}>
            <NewAgent t={newAgentCopy(t)} workspaces={choices} make={make} />
          </FormDialog>
        }
      >
        <FilterField value={view.q} label={t.shell.filter} placeholder={t.shell.filterPlaceholder} clear={t.shell.clearFilter} clearHref="/agents" />
        <ListBar agents={agents} view={view} sort={sort} t={t} />
        <AgentsTable agents={agents} shown={filtered(agents, view)} href={agentId => agentsHref(view, agentId)} brief={brief} t={t} />
      </Page>
    </AppShell>
  );
}
