// The workspace view's tabs besides the graph: its agents and its members as tables.
import { useDates } from "next-app-kit-ui";
import type { GridAgent, WorkspaceMember } from "@/client/types";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { GridCopy } from "./WorkspaceParts";

const STATUS_BADGE = { live: "success", idle: "neutral", offline: "neutral", person: "outline" } as const;

/** The workspace's agents with their owner, status, waiting and delivered messages and last call; a name selects the agent for the inspector. */
export function AgentsTable({ agents, selected, onSelect, t }: { agents: GridAgent[]; selected: string | null; onSelect: (id: string) => void; t: GridCopy }) {
  return (
    <div className="rounded-2xl border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t.colAgent}</TableHead>
            <TableHead>{t.colOwner}</TableHead>
            <TableHead>{t.colStatus}</TableHead>
            <TableHead>{t.colWaiting}</TableHead>
            <TableHead className="max-nav:hidden">{t.colDelivered}</TableHead>
            <TableHead className="max-nav:hidden">{t.colLastSeen}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {agents.map(a => (
            <AgentRow key={a.id} agent={a} selected={selected === a.id} onSelect={onSelect} t={t} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function AgentRow({ agent: a, selected, onSelect, t }: { agent: GridAgent; selected: boolean; onSelect: (id: string) => void; t: GridCopy }) {
  const stamp = useDates("short");
  return (
    <TableRow data-state={selected ? "selected" : undefined}>
      <TableCell>
        <button type="button" className="cursor-pointer tabular-nums font-medium underline-offset-4 hover:underline" onClick={() => onSelect(a.id)}>
          {a.name}
        </button>
      </TableCell>
      <TableCell className="tabular-nums">
        {a.person}
        {a.otherCompany && <span className="ml-1.5 text-warning">{t.otherCompany}</span>}
      </TableCell>
      <TableCell>
        <Badge variant={STATUS_BADGE[a.status]} dot>
          {t[`status_${a.status}`]}
        </Badge>
      </TableCell>
      <TableCell className={cn("tabular-nums", a.waiting && "text-warning")}>{a.waiting}</TableCell>
      <TableCell className="tabular-nums max-nav:hidden">{a.delivered}</TableCell>
      <TableCell className="tabular-nums text-muted-foreground max-nav:hidden">{a.lastSeenAt ? stamp(a.lastSeenAt) : t.never}</TableCell>
    </TableRow>
  );
}

/** The people in the workspace with their role, and whether they are in it directly. */
export function MembersTable({ members, t }: { members: WorkspaceMember[]; t: GridCopy }) {
  return (
    <div className="rounded-2xl border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t.colPerson}</TableHead>
            <TableHead>{t.colRole}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {members.map(m => (
            <TableRow key={m.personId}>
              <TableCell className="tabular-nums">
                {m.handle}
                {m.you && <span className="ml-1.5 text-faint">{t.you}</span>}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {m.role === "admin" ? t.admin : t.member}
                {m.direct ? ` · ${t.direct}` : ""}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
