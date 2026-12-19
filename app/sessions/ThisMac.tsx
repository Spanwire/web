import type { DoorSession, LocalStation } from "@/client/local";
import Link from "@/components/Link";
import { localPlatform } from "@/client/local";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { SessionsCopy } from "./copy";
import { localPageOf } from "./local-start";
import { localRowId } from "./local-take-over";
import { LocalTakeOver } from "./LocalTakeOver";
import { LINKED } from "./session-text";

const STATES = ["needs_you", "working", "unsaved", "pr_open", "done", "stopped"] as const;

/** What a session's state is called; unknown for one the UI doesn't know yet. */
function stateText(x: DoorSession, t: SessionsCopy): string {
  const state = STATES.find(s => s === (x.status === "stopped" ? "stopped" : x.state)) ?? "unknown";
  return t[`state_${state}`];
}

/** One session of this machine's stations: its name (a driven one's to its local page), its station, its state, Continue in Spanwire. */
function LocalRow({ door, x, t }: { door: LocalStation; x: DoorSession; t: SessionsCopy }) {
  return (
    <TableRow id={localRowId(door.name, x.sessionId)} data-testid="local-session" className={LINKED}>
      <TableCell className="font-medium">
        {x.kind === "driven" ? (
          <Link href={localPageOf(door.name, x.sessionId)} className="underline">
            {x.name || x.shortId}
          </Link>
        ) : (
          x.name || x.shortId
        )}
      </TableCell>
      <TableCell>{door.name}</TableCell>
      <TableCell>{stateText(x, t)}</TableCell>
      <TableCell className="text-right">
        <LocalTakeOver door={door} x={x} t={t} />
      </TableCell>
    </TableRow>
  );
}

/** The sessions of this machine's stations: a driven one opens on its local page, read over the station's door; any other can continue in
 * Spanwire (#366). Each row has an id the side bar's Needs you links to. */
function LocalSessions({ stations, t }: { stations: LocalStation[]; t: SessionsCopy }) {
  const rows = stations.flatMap(door => door.sessions.map(x => ({ door, x })));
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
          <TableHead>
            <span className="sr-only">{t.colActions}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ door, x }) => (
          <LocalRow key={`${door.name}/${x.sessionId}`} door={door} x={x} t={t} />
        ))}
      </TableBody>
    </Table>
  );
}

/**
 * The sessions on this machine's stations in Spanwire's app (#320, ADR 0065), straight from their doors; the stations themselves are rows
 * of the stations' table (#364). In a browser there is no way to them, and it doesn't show.
 */
export function ThisMac({ stations, t }: { stations: LocalStation[] | null; t: SessionsCopy }) {
  if (!stations?.some(s => s.sessions.length)) {
    return null;
  }
  return (
    <section aria-labelledby="this-mac" className="grid gap-2" data-testid="this-mac">
      <h2 id="this-mac" className="text-[15px] font-semibold">
        {t.thisMac[localPlatform() ?? "macos"]}
      </h2>
      <LocalSessions stations={stations} t={t} />
    </section>
  );
}
