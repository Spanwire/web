// The Stations tab of the Stations page (ADR 0059): one table of every station, for a company with hundreds of them: search, a filter by
// online, offline and needs you, and a page of PAGE at a time. A row's name opens the station's page; Start session and its ⋯ menu are on it.
import Link from "@/components/Link";
import { useMemo, useState } from "react";
import type { SessionView, StationView } from "@/client/types";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { SessionsCopy } from "./copy";
import { CARD, LINKED, since } from "./session-text";
import { PresenceBadge, StartLink, StationMenu, type StationsProps } from "./StationParts";

const PAGE = 25;
const NONE = "—";
const FILTERS = ["all", "online", "offline", "needs"] as const;
type Filter = (typeof FILTERS)[number];

type Row = { s: StationView; needs: number };
type Acts = Pick<StationsProps, "onEdit" | "onReissue" | "onRevoke" | "onSettings" | "onRefresh">;

/** Whether a station passes the filter and the search. */
function keeps(r: Row, filter: Filter, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q && !`${r.s.name} ${r.s.host?.os ?? ""}`.toLowerCase().includes(q)) {
    return false;
  }
  return filter === "all" || (filter === "online" && r.s.online) || (filter === "offline" && !r.s.online) || (filter === "needs" && r.needs > 0);
}

/** The stations with how many of their sessions need the person, those first, then by name. */
function rowsOf(stations: StationView[], sessions: SessionView[]): Row[] {
  const needs = new Map<string, number>();
  for (const x of sessions) {
    if (x.state === "needs_you") {
      needs.set(x.stationId, (needs.get(x.stationId) ?? 0) + 1);
    }
  }
  // A presence-only station has no sessions here, only its own count (ADR 0065).
  return stations
    .map(s => ({ s, needs: s.boundary === "presence" ? s.needsYou : (needs.get(s.id) ?? 0) }))
    .sort((a, b) => b.needs - a.needs || a.s.name.localeCompare(b.s.name));
}

/** The filter's words: All, online, offline and needs you, each with its count. */
function filterLabel(f: Filter, t: SessionsCopy) {
  return { all: t.all, online: t.filterOnline, offline: t.filterOffline, needs: t.state_needs_you }[f];
}

/** The search field and the filter buttons with their counts. */
function Toolbar({
  rows,
  filter,
  setFilter,
  query,
  setQuery,
  t,
}: {
  rows: Row[];
  filter: Filter;
  setFilter: (f: Filter) => void;
  query: string;
  setQuery: (q: string) => void;
  t: SessionsCopy;
}) {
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

/** One station's row: its name (to its page) and system, whether it is online, its sessions, how many need the person, when it was seen. */
function StationRow({ r, now, t, ...acts }: { r: Row; now: number; t: SessionsCopy } & Acts) {
  const { s } = r;
  return (
    <TableRow id={`station-${s.id}`} data-testid="station" data-online={s.online} className={LINKED}>
      <TableCell className="max-nav:flex-1">
        <span className="flex min-w-0 items-center gap-2">
          <Link href={`/sessions/${encodeURIComponent(s.id)}`} className="truncate font-medium hover:underline">
            {s.name}
          </Link>
          <PresenceBadge s={s} t={t} />
        </span>
        <small className="block truncate text-label text-muted-foreground">{s.host?.os || NONE}</small>
      </TableCell>
      <TableCell>
        <Badge variant={s.online ? "success" : "neutral"} dot>
          {s.online ? t.online : t.offline}
        </Badge>
      </TableCell>
      <TableCell className="tabular-nums max-nav:hidden">
        {s.boundary === "presence" ? <span className="text-muted-foreground">{NONE}</span> : s.sessions}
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
      <TableCell className="tabular-nums text-muted-foreground max-nav:hidden">{lastSeen(s, now, t)}</TableCell>
      <TableCell className="text-right whitespace-nowrap max-nav:ml-auto">
        <span className="inline-flex items-center justify-end gap-1">
          {s.online && s.drives && <StartLink s={s} t={t} />}
          <StationMenu s={s} t={t} {...acts} />
        </span>
      </TableCell>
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
function useStationsView(stations: StationView[], sessions: SessionView[]) {
  const [filter, setFilterState] = useState<Filter>("all");
  const [query, setQueryState] = useState("");
  const [page, setPage] = useState(0);
  const rows = useMemo(() => rowsOf(stations, sessions), [stations, sessions]);
  const shown = rows.filter(r => keeps(r, filter, query));
  const setFilter = (f: Filter) => (setFilterState(f), setPage(0));
  const setQuery = (q: string) => (setQueryState(q), setPage(0));
  return { rows, shown, filter, setFilter, query, setQuery, page, setPage };
}

/** The Stations tab: every station, searched, filtered and paged. */
export function StationsTable({
  stations,
  sessions,
  now,
  t,
  ...acts
}: { stations: StationView[]; sessions: SessionView[]; now: number; t: SessionsCopy } & Acts) {
  const { rows, shown, filter, setFilter, query, setQuery, page, setPage } = useStationsView(stations, sessions);
  return (
    <section aria-label={t.stationsLabel} className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <Toolbar rows={rows} filter={filter} setFilter={setFilter} query={query} setQuery={setQuery} t={t} />
      <div className={CARD}>
        {shown.length ? (
          <Table>
            <Head t={t} />
            <TableBody>
              {shown.slice(page * PAGE, (page + 1) * PAGE).map(r => (
                <StationRow key={r.s.id} r={r} now={now} t={t} {...acts} />
              ))}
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
