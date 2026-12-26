// The Stations tab of the Stations page (ADR 0059): one table of every station, for a company with hundreds of them: search, a filter by
// online, offline and needs you, and a page of PAGE at a time. A row's name opens the station's page; Start session and its ⋯ menu are on it.
// In Spanwire's app a station on this machine is one row, its door's data where the hub has none (#364, joined-stations.ts). Stations that
// name the same machine stand together under one heading (#484, station-groups.ts).
import Link from "@/components/Link";
import { Fragment, useMemo, useState } from "react";
import type { Boundary, LocalStation } from "@/client/local";
import { localPlatform } from "@/client/local";
import type { SessionView, StationView } from "@/client/types";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { SessionsCopy } from "./copy";
import { CARD, LINKED, since } from "./session-text";
import { joinStations, startsOverDoor, startValueOf, type JoinedStation } from "./joined-stations";
import { groupByMachine, pageOf, shortName, wholeOf } from "./station-groups";
import { MachineHeading, PresenceBadge, reachable, StartLink, StationMenu, UsageBadge, type StationsProps } from "./StationParts";
import { StationWake } from "./StationWake";
import { StatusBadge, UpdateBadge, UpdateButton } from "./StationUpdates";

const PAGE = 25;
const NONE = "—";
const FILTERS = ["all", "online", "offline", "needs"] as const;
type Filter = (typeof FILTERS)[number];

type Row = { j: JoinedStation; needs: number };
type Acts = Pick<StationsProps, "onReissue" | "onRevoke" | "onSettings" | "onRefresh"> & {
  /** Start session over a station's door here, in the start dialog with that station chosen (its startValueOf). */
  onStartHere: (key: string) => void;
};
type ToolbarProps = { rows: Row[]; filter: Filter; setFilter: (f: Filter) => void; query: string; setQuery: (q: string) => void; t: SessionsCopy };
type TableProps = { stations: StationView[]; doors: LocalStation[] | null; sessions: SessionView[]; now: number; t: SessionsCopy } & Acts;
type Grouped = { machine?: string | null; grouped?: boolean };
type CellProps = { now: number; t: SessionsCopy } & Grouped;

/** Whether a station passes the filter and the search: by name, system or machine (#484). */
function keeps(r: Row, filter: Filter, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q && !`${r.j.name} ${r.j.hub?.host?.os ?? ""} ${r.j.hub?.machine ?? ""}`.toLowerCase().includes(q)) {
    return false;
  }
  const online = reachable(r.j);
  return filter === "all" || (filter === "online" && online) || (filter === "offline" && !online) || (filter === "needs" && r.needs > 0);
}

/** How many of a station's sessions need the person: its door's count while it is open, which sees them all, else the hub's. */
function needsOf(j: JoinedStation, needs: Map<string, number>): number {
  if (j.door?.door === "open") {
    return j.door.needsYou;
  }
  if (!j.hub) {
    return 0;
  }
  // A presence-only station has no sessions here, only its own count (ADR 0065).
  return j.hub.boundary === "presence" ? j.hub.needsYou : (needs.get(j.hub.id) ?? 0);
}

/** The stations with how many of their sessions need the person, those first, then by name. */
function rowsOf(stations: JoinedStation[], sessions: SessionView[]): Row[] {
  const needs = new Map<string, number>();
  for (const x of sessions) {
    if (x.state === "needs_you") {
      needs.set(x.stationId, (needs.get(x.stationId) ?? 0) + 1);
    }
  }
  return stations.map(j => ({ j, needs: needsOf(j, needs) })).sort((a, b) => b.needs - a.needs || a.j.name.localeCompare(b.j.name));
}

/** The filter's words: All, online, offline and needs you, each with its count. */
function filterLabel(f: Filter, t: SessionsCopy) {
  return { all: t.all, online: t.filterOnline, offline: t.filterOffline, needs: t.state_needs_you }[f];
}

/** The search field and the filter buttons with their counts. */
function Toolbar({ rows, filter, setFilter, query, setQuery, t }: ToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Input
        type="search"
        aria-label={t.stationsSearch}
        placeholder={t.stationsSearchPlaceholder}
        value={query}
        onChange={e => setQuery(e.target.value)}
        className="min-w-0 flex-[1_1_240px] sm:max-w-[360px]"
      />
      <fieldset aria-label={t.stationsFilterLabel} className="flex flex-wrap gap-2">
        {FILTERS.map(f => (
          <Button key={f} type="button" size="sm" variant={filter === f ? "default" : "secondary"} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {filterLabel(f, t)}
            <span className="font-normal">{rows.filter(r => keeps(r, f, "")).length}</span>
          </Button>
        ))}
      </fieldset>
    </div>
  );
}

/** When the station was last seen: now while it is online. */
function lastSeen(s: StationView, now: number, t: SessionsCopy): string {
  if (s.online) {
    return t.lastSeenNow;
  }
  return s.lastSeenAt ? fill(t.lastSeenAgo, { ago: since(now, s.lastSeenAt, t) }) : NONE;
}

/** What a station's boundary is called. */
function boundaryText(boundary: Boundary | null, t: SessionsCopy): string {
  if (boundary === "connected") {
    return t.boundaryConnected;
  }
  if (boundary === "presence") {
    return t.presenceOnly;
  }
  return boundary === "local" ? t.boundaryLocal : t.boundaryUnknown;
}

/** The line under a station's name: why its door is shut and what to do, else its system, else where a door alone keeps its sessions. */
function detailOf(j: JoinedStation, t: SessionsCopy): string {
  const d = j.door;
  if (d?.door === "shut") {
    return `${fill(t.doorShutWhy, { error: d.error ?? "" })} ${t.doorShutFix}`;
  }
  if (j.hub) {
    return j.hub.host?.os || NONE;
  }
  return d?.door === "open" ? boundaryText(d.boundary, t) : t.boundaryUnknown;
}

/** The station's name, to its page on the hub; a door alone has no page there. Marked when it is on this machine, and when it is presence-only. */
/** A station's name: cut short when long, never narrower than a short name. */
const NAME = "min-w-16 max-w-full truncate font-medium";

function NameCell({ j, now, t, machine = null, grouped = false }: { j: JoinedStation } & CellProps) {
  const shut = j.door?.door === "shut";
  // Under its machine's heading the name shows only what the machine's name doesn't already say ("Studio One" under "Studio" is "One"),
  // with the whole name for a screen reader; everywhere else it stands whole.
  const shown = grouped ? shortName(j.name, machine) : j.name;
  return (
    // The name takes the room the other columns leave, and no more: a long name is cut short rather than pushing the row's actions out of
    // the card (the table scrolls sideways otherwise). It keeps a readable minimum, and the badges wrap under it rather than squeeze it:
    // WebKit, the app's engine, otherwise gave a cut-short name beside them no room at all.
    <TableCell className={`max-nav:flex-1 nav:w-full nav:max-w-0 ${grouped ? "pl-8" : ""}`}>
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        {j.hub ? (
          <Link href={`/sessions/${encodeURIComponent(j.hub.id)}`} className={`${NAME} hover:underline`} aria-label={shown === j.name ? undefined : j.name}>
            {shown}
          </Link>
        ) : (
          <span className={NAME} aria-label={shown === j.name ? undefined : j.name}>
            {shown}
          </span>
        )}
        {j.hub && <PresenceBadge s={j.hub} t={t} />}
        {j.hub && <UsageBadge s={j.hub} now={now} t={t} />}
        {j.hub && <UpdateBadge s={j.hub} t={t} />}
        {j.hub && <UpdateButton s={j.hub} t={t} />}
        {j.door && (
          <Badge variant="neutral" data-testid="on-this-mac">
            {t.onThisMac[localPlatform() ?? "macos"]}
          </Badge>
        )}
      </span>
      <small className={`block text-label text-muted-foreground ${shut ? "whitespace-normal" : "truncate"}`}>{detailOf(j, t)}</small>
    </TableCell>
  );
}

/** Being updated, online or offline on the hub; for a door alone, whether it is open, opening or shut. */
function StatusCell({ j, t }: { j: JoinedStation; t: SessionsCopy }) {
  if (j.hub) {
    return <StatusBadge s={j.hub} t={t} />;
  }
  const d = j.door as LocalStation;
  const words = { open: t.online, opening: t.boundaryUnknown, shut: t.doorShut }[d.door];
  return (
    <Badge variant={d.door === "open" ? "success" : "neutral"} dot>
      {words}
    </Badge>
  );
}

/** How many sessions the station has: its door's while it is open, else the hub's; none shown for a presence-only one the hub sees no sessions of. */
function SessionsCell({ j }: { j: JoinedStation }) {
  if (j.door?.door === "open") {
    return <>{j.door.sessions.length}</>;
  }
  if (!j.hub || j.hub.boundary === "presence") {
    return <span className="text-muted-foreground">{NONE}</span>;
  }
  return <>{j.hub.sessions}</>;
}

/** Start session, over the station's door here or on its page on the hub, waking its machine (#61), and the hub's ⋯ menu. */
function ActionsCell({ j, t, now, onStartHere, ...acts }: { j: JoinedStation; t: SessionsCopy; now: number } & Acts) {
  const s = j.hub;
  let start = null;
  if (startsOverDoor(j)) {
    start = (
      <Button type="button" size="sm" variant="secondary" className="max-nav:order-last max-nav:w-full" onClick={() => onStartHere(startValueOf(j))}>
        <Icon icon={ACTION_ICONS.start} />
        {t.startButton}
      </Button>
    );
  } else if (s?.online && s.boundary === "connected") {
    start = <StartLink s={s} t={t} />;
  }
  return (
    <TableCell className="text-right whitespace-nowrap max-nav:ml-auto">
      <span className="inline-flex items-center justify-end gap-1">
        {start}
        {s && <StationWake s={s} t={t} now={now} />}
        {s && <StationMenu s={s} t={t} {...acts} />}
      </span>
    </TableCell>
  );
}

/** One station's row: its name (to its page) and system, whether it is online, its sessions, how many need the person, when it was seen. */
function StationRow({ r, now, t, machine = null, grouped = false, ...acts }: { r: Row } & CellProps & Acts) {
  const { j } = r;
  return (
    <TableRow id={`station-${j.hub?.id ?? j.key}`} data-testid="station" data-online={reachable(j)} className={LINKED}>
      <NameCell j={j} now={now} t={t} machine={machine} grouped={grouped} />
      <TableCell>
        <StatusCell j={j} t={t} />
      </TableCell>
      <TableCell className="tabular-nums max-nav:hidden">
        <SessionsCell j={j} />
      </TableCell>
      <TableCell className="max-nav:hidden">
        {r.needs ? (
          <Badge variant="warning" dot>
            {r.needs}
          </Badge>
        ) : (
          <span className="text-muted-foreground">{NONE}</span>
        )}
      </TableCell>
      <TableCell className="tabular-nums text-muted-foreground max-nav:hidden">{j.hub ? lastSeen(j.hub, now, t) : NONE}</TableCell>
      <ActionsCell j={j} t={t} now={now} {...acts} />
    </TableRow>
  );
}

/** Which page of the table is shown, and the buttons to the one before and after. */
function Pager({ page, setPage, total, t }: { page: number; setPage: (p: number) => void; total: number; t: SessionsCopy }) {
  const from = total ? page * PAGE + 1 : 0;
  const to = Math.min(total, (page + 1) * PAGE);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-data text-muted-foreground">
      <span className="tabular-nums">{fill(t.stationsPage, { from, to, total })}</span>
      {total > PAGE && (
        <span className="flex gap-1">
          <Button type="button" variant="ghost" size="icon-sm" aria-label={t.previousPage} disabled={page === 0} onClick={() => setPage(page - 1)}>
            <Icon icon={ACTION_ICONS.expand} className="rotate-180" />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={t.nextPage} disabled={to >= total} onClick={() => setPage(page + 1)}>
            <Icon icon={ACTION_ICONS.expand} />
          </Button>
        </span>
      )}
    </div>
  );
}

/** The table's head. */
function Head({ t }: { t: SessionsCopy }) {
  return (
    <TableHeader>
      <TableRow>
        <TableHead>{t.station}</TableHead>
        <TableHead>{t.colStationStatus}</TableHead>
        <TableHead>{t.colSessions}</TableHead>
        <TableHead>{t.colNeedsYou}</TableHead>
        <TableHead>{t.colLastSeen}</TableHead>
        <TableHead>
          <span className="sr-only">{t.colActions}</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

/** The table's search, filter and page, and the rows they leave; a new search or filter goes back to the first page. */
function useStationsView(stations: JoinedStation[], sessions: SessionView[]) {
  const [filter, setFilterState] = useState<Filter>("all");
  const [query, setQueryState] = useState("");
  const [page, setPage] = useState(0);
  const rows = useMemo(() => rowsOf(stations, sessions), [stations, sessions]);
  const shown = rows.filter(r => keeps(r, filter, query));
  const setFilter = (f: Filter) => (setFilterState(f), setPage(0));
  const setQuery = (q: string) => (setQueryState(q), setPage(0));
  return { rows, shown, filter, setFilter, query, setQuery, page, setPage };
}

/** The Stations tab: every station, searched, filtered and paged; in Spanwire's app, this machine's joined in (`doors`). */
export function StationsTable({ stations, doors, sessions, now, t, ...acts }: TableProps) {
  const joined = useMemo(() => joinStations(stations, doors), [stations, doors]);
  const { rows, shown, filter, setFilter, query, setQuery, page, setPage } = useStationsView(joined, sessions);
  // Stations that name the same machine stand together under one heading (#484); a heading's counts are the whole group's, even where a page
  // cuts the group and the heading stands on both of its pages.
  const grouped = useMemo(() => groupByMachine(shown, r => r.j.hub?.machine ?? null), [shown]);
  const pageRows = useMemo(() => pageOf(grouped, page, PAGE), [grouped, page]);
  const whole = useMemo(() => wholeOf(grouped), [grouped]);
  return (
    <section aria-label={t.stationsLabel} className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <Toolbar rows={rows} filter={filter} setFilter={setFilter} query={query} setQuery={setQuery} t={t} />
      <div className={CARD}>
        {shown.length ? (
          <Table>
            <Head t={t} />
            <TableBody>
              {pageRows.map(row =>
                row.kind === "machine" ? (
                  <Fragment key={`machine-${row.machine}`}>
                    <MachineHeading machine={row.machine} rows={whole.get(row.machine) ?? row.items} t={t} />
                    {row.items.map(r => (
                      <StationRow key={r.j.key} r={r} now={now} t={t} machine={row.machine} grouped {...acts} />
                    ))}
                  </Fragment>
                ) : (
                  <StationRow key={row.item.j.key} r={row.item} now={now} t={t} {...acts} />
                ),
              )}
            </TableBody>
          </Table>
        ) : (
          <p className="flex flex-wrap items-baseline gap-3 px-4 py-6 text-sm text-muted-foreground">
            <span>{t.noStationMatch}</span>
            <Button type="button" variant="secondary" onClick={() => (setFilter("all"), setQuery(""))}>
              {t.showAllStations}
            </Button>
          </p>
        )}
        <Pager page={page} setPage={setPage} total={shown.length} t={t} />
      </div>
    </section>
  );
}
