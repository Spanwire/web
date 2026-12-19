import type { Boundary, DoorSession, LocalStation } from "@/client/local";
import Link from "@/components/Link";
import { useLocalStations, localPlatform } from "@/client/local";
import { fill } from "@/components/fill";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { SessionsCopy } from "./copy";
import { localPageOf } from "./local-start";
import { LocalStart } from "./LocalStart";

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

/** What a station's door says in the boundary column: where its sessions go once open, else that it is opening or shut. */
function boundaryCell(s: LocalStation, t: SessionsCopy): string {
  if (s.door === "shut") {
    return t.doorShut;
  }
  return s.door === "opening" ? t.boundaryUnknown : boundaryText(s.boundary, t);
}

/** One of this machine's stations: its name, its boundary, its sessions and how many need the person; a shut door says why instead, and what to do. */
function LocalRow({ s, t }: { s: LocalStation; t: SessionsCopy }) {
  return (
    <TableRow data-testid="local-station">
      <TableCell className="font-medium">{s.name}</TableCell>
      <TableCell>
        <Badge variant="neutral">{boundaryCell(s, t)}</Badge>
      </TableCell>
      {s.door === "shut" ? (
        <TableCell colSpan={2} className="text-sm whitespace-normal text-muted-foreground">
          {fill(t.doorShutWhy, { error: s.error ?? "" })} {t.doorShutFix}
        </TableCell>
      ) : (
        <>
          <TableCell className="tabular-nums">{s.door === "open" ? s.sessions.length : "—"}</TableCell>
          <TableCell className="tabular-nums">{s.needsYou || "—"}</TableCell>
        </>
      )}
    </TableRow>
  );
}

/** This machine's stations as a table. */
function LocalTable({ stations, t }: { stations: LocalStation[]; t: SessionsCopy }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t.station}</TableHead>
          <TableHead>{t.colBoundary}</TableHead>
          <TableHead>{t.colSessions}</TableHead>
          <TableHead>{t.colNeedsYou}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {stations.map(s => (
          <LocalRow key={s.name} s={s} t={t} />
        ))}
      </TableBody>
    </Table>
  );
}

const STATES = ["needs_you", "working", "unsaved", "pr_open", "done", "stopped"] as const;

/** What a session's state is called; unknown for one the UI doesn't know yet. */
function stateText(x: DoorSession, t: SessionsCopy): string {
  const state = STATES.find(s => s === (x.status === "stopped" ? "stopped" : x.state)) ?? "unknown";
  return t[`state_${state}`];
}

/** The sessions of this machine's stations: a driven one opens on its local page, read over the station's door. */
function LocalSessions({ stations, t }: { stations: LocalStation[]; t: SessionsCopy }) {
  const rows = stations.flatMap(st => st.sessions.map(x => ({ station: st.name, x })));
  if (!rows.length) {
    return null;
  }
  return (
    <Table aria-label={t.thisMacSessions}>
      <TableHeader>
        <TableRow>
          <TableHead>{t.colSession}</TableHead>
          <TableHead>{t.station}</TableHead>
          <TableHead>{t.colState}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ station, x }) => (
          <TableRow key={`${station}/${x.sessionId}`} data-testid="local-session">
            <TableCell className="font-medium">
              {x.kind === "driven" ? (
                <Link href={localPageOf(station, x.sessionId)} className="underline">
                  {x.name || x.shortId}
                </Link>
              ) : (
                x.name || x.shortId
              )}
            </TableCell>
            <TableCell>{station}</TableCell>
            <TableCell>{stateText(x, t)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/**
 * "This Mac" in Spanwire's app (#320, ADR 0065): the stations on this machine, straight from their local doors, with each one's boundary.
 * In a browser there is no way to them, and it doesn't show.
 */
export function ThisMac({ t }: { t: SessionsCopy }) {
  const stations = useLocalStations();
  if (!stations) {
    return null;
  }
  return (
    <section aria-labelledby="this-mac" className="grid gap-2" data-testid="this-mac">
      <h2 id="this-mac" className="text-[15px] font-semibold">
        {t.thisMac[localPlatform() ?? "macos"]}
      </h2>
      <p className="text-sm text-muted-foreground">{stations.length ? t.thisMacIntro : t.thisMacNone}</p>
      {stations.length > 0 && <LocalTable stations={stations} t={t} />}
      <LocalSessions stations={stations} t={t} />
      <LocalStart stations={stations} t={t} />
    </section>
  );
}
