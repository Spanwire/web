// The Sessions page's stations: a card each (or how to add the first), on a station's own page with its tmux leftovers.
import Link from "@/components/Link";
import { useDates } from "next-app-kit-ui";
import type { SessionsList, StationView } from "@/client/types";
import { count, fill } from "@/components/fill";
import { ACTION_ICONS, Icon, NAV_ICONS } from "@/components/icons";
import { RowMenu } from "@/components/RowMenu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableRow } from "@/components/ui/table";
import { CleanUp } from "./CleanUp";
import type { SessionsCopy } from "./copy";
import { refresh } from "./actions";
import type { Closing, Say } from "./SessionDialogs";
import { StationWake } from "./StationWake";
import { StatusBadge, UpdateBadge } from "./StationUpdates";
import { UpdateNotice } from "./UpdateNotice";
import { CARD, LINKED, stationDetail, usageOf } from "./session-text";
import type { JoinedStation } from "./joined-stations";

/** What the stations section takes: the stations, the time, the words and what its menus open. */
export type StationsProps = {
  stations: StationView[];
  now: number;
  t: SessionsCopy;
  onAdd: () => void;
  onReissue: (s: StationView) => void;
  onRevoke: (s: StationView) => void;
  onSettings: (s: StationView) => void;
  /** Asks the station for its sessions again. */
  onRefresh: (s: StationView) => void;
  /** Opens the dialog that closes a tmux leftover. */
  onCloseTmux: (c: Closing) => void;
  /** On the station's own page, whose header has Start session already. */
  single?: boolean;
};
type RowProps = Pick<StationsProps, "now" | "t" | "onReissue" | "onRevoke" | "onSettings" | "onRefresh" | "onCloseTmux" | "single"> & {
  s: StationView;
};

/**
 * A station's ⋯ menu: refreshing it (while online), its settings (#301: its session settings and its station settings, in one dialog), a new
 * install command and revoking it. A presence-only station takes no command (ADR 0065): no refreshing it.
 */
export function StationMenu({ s, t, onReissue, onRevoke, onSettings, onRefresh }: Omit<RowProps, "now" | "single" | "onCloseTmux">) {
  return (
    <RowMenu
      label={fill(t.moreFor, { name: s.name })}
      actions={[
        s.online && s.boundary !== "presence" && { label: t.refresh, icon: ACTION_ICONS.refresh, onSelect: () => onRefresh(s) },
        { label: t.settings, icon: ACTION_ICONS.settings, onSelect: () => onSettings(s) },
        { label: t.reissue, icon: ACTION_ICONS.install, onSelect: () => onReissue(s) },
        { label: t.revoke, icon: ACTION_ICONS.revoke, danger: true, onSelect: () => onRevoke(s) },
      ]}
    />
  );
}

/** The badge of a presence-only station (ADR 0065): it keeps its sessions on its machine. */
export function PresenceBadge({ s, t }: { s: StationView; t: SessionsCopy }) {
  if (s.boundary !== "presence") {
    return null;
  }
  return (
    <Badge variant="neutral" data-testid="presence-only">
      {t.presenceOnly}
    </Badge>
  );
}

/** How much of its Claude login's limits a station has used (#425), when to warn at 90 % of the 5-hour one; nothing when it reports none. */
export function UsageBadge({ s, now, t }: { s: StationView; now: number; t: SessionsCopy }) {
  const u = usageOf(s, now, t);
  if (!u) {
    return null;
  }
  return (
    <Badge variant={u.high ? "warning" : "neutral"} title={u.title} aria-label={`${u.text}. ${u.title}`} data-testid="claude-usage" className="tabular-nums">
      {u.text}
    </Badge>
  );
}

/** Start session on a station: its page, with the start form open. */
export function StartLink({ s, t }: { s: StationView; t: SessionsCopy }) {
  return (
    <Button asChild size="sm" variant="secondary" className="max-nav:order-last max-nav:w-full">
      <Link href={`/sessions/${encodeURIComponent(s.id)}?start=session`}>
        <Icon icon={ACTION_ICONS.start} />
        {t.startButton}
      </Link>
    </Button>
  );
}

/** Whether the station can be reached: online on the hub, or for a door alone, open. */
export const reachable = (j: JoinedStation) => (j.hub ? j.hub.online : j.door?.door === "open");

/** A machine's heading row (#484): the machine's name, how many of its stations are online, and how many sessions need the person, when any
 * do. The counts are the whole group's, not just this page's. */
export function MachineHeading({ machine, rows, t }: { machine: string; rows: { j: JoinedStation; needs: number }[]; t: SessionsCopy }) {
  const online = rows.filter(r => reachable(r.j)).length;
  const needs = rows.reduce((n, r) => n + r.needs, 0);
  return (
    <TableRow data-testid="machine-heading" className="bg-muted/40 hover:bg-muted/40">
      <th scope="colgroup" colSpan={6} className="px-4 py-2 text-left align-middle text-[13px] font-semibold whitespace-nowrap">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span>{machine}</span>
          <span className="text-label font-normal text-muted-foreground">{fill(t.machineOnline, { online, total: rows.length })}</span>
          {needs > 0 && <span className="text-label font-normal text-muted-foreground">{count(needs, t.presenceNeedsYouOne, t.presenceNeedsYou)}</span>}
        </span>
      </th>
    </TableRow>
  );
}

/** A station card's first line: its name, to its page, whether it is online, whether it is presence-only, its Claude usage, and whether a
 * newer release is available. */
function CardTitle({ s, now, t }: { s: StationView; now: number; t: SessionsCopy }) {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-2">
      <Link href={`/sessions/${encodeURIComponent(s.id)}`} className="truncate font-medium hover:underline">
        {s.name}
      </Link>
      <StatusBadge s={s} t={t} />
      <PresenceBadge s={s} t={t} />
      <UsageBadge s={s} now={now} t={t} />
      <UpdateBadge s={s} t={t} />
    </span>
  );
}

/** One station's card: its name, whether it is online, what it runs, Start session while it can, in its ⋯ menu refreshing it, its
 * settings, a new install command and revoking it, and on its own page the tmux leftovers of an online one, its update (#487, #67)
 * and the last clean-up of working copies (#68). */
function StationCard({ s, now, t, onReissue, onRevoke, onSettings, onRefresh, onCloseTmux, single }: RowProps) {
  return (
    <li
      id={`station-${s.id}`}
      data-testid="station"
      data-online={s.online}
      className={`${CARD} ${LINKED} flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3`}
    >
      <span className="grid min-w-0 flex-1 gap-0.5">
        <CardTitle s={s} now={now} t={t} />
        <small className="truncate tabular-nums text-label text-muted-foreground">{stationDetail(s, now, t)}</small>
      </span>
      {s.online && s.boundary === "connected" && !single && <StartLink s={s} t={t} />}
      <StationWake s={s} t={t} now={now} full={single} />
      <StationMenu s={s} t={t} onReissue={onReissue} onRevoke={onRevoke} onSettings={onSettings} onRefresh={onRefresh} />
      {single && s.boundary === "presence" && <p className="basis-full border-t border-border pt-2 text-sm text-muted-foreground">{t.presenceIntro}</p>}
      {single && <UpdateNotice s={s} t={t} />}
      {single && <CleanUp s={s} t={t} />}
      {single && s.online && s.leftovers.length > 0 && (
        <div className="grid basis-full gap-2 border-t border-border pt-2 text-sm">
          <Leftovers s={s} t={t} onClose={onCloseTmux} />
        </div>
      )}
    </li>
  );
}

/** The person's stations, a card each; Add station is the page header's action (SessionsView). */
function StationsCard({ stations, now, t, ...acts }: Omit<StationsProps, "onAdd">) {
  return (
    <ul className="grid gap-2">
      {stations.map(s => (
        <StationCard key={s.id} s={s} now={now} t={t} {...acts} />
      ))}
    </ul>
  );
}

/** The page's dialogs that a station's card, row and menu open. */
type StationDialogs = {
  addStation: () => void;
  setReissuing: (s: StationView) => void;
  setRevoking: (s: StationView) => void;
  setConfiguring: (s: StationView) => void;
  setClosing: (c: Closing) => void;
};

/** What a station's card, row and menu do: open those dialogs, or refresh it, saying so only when that fails. */
export function stationActsOf(d: StationDialogs, say: Say, t: SessionsCopy) {
  async function onRefresh(s: StationView) {
    const r = await refresh(s.id);
    if (!r.ok) {
      say(false, `${t.failed} ${r.error}`);
    }
  }
  return {
    onAdd: d.addStation,
    onReissue: d.setReissuing,
    onRevoke: d.setRevoking,
    onSettings: d.setConfiguring,
    onRefresh,
    onCloseTmux: d.setClosing,
  };
}

/** The way to the set-up keys (#77), with which machines add their own stations, beside Add station. */
export function SetUpKeysLink({ t }: { t: SessionsCopy }) {
  return (
    <Button asChild size="sm" variant="secondary">
      <Link href="/set-up-keys">
        <Icon icon={NAV_ICONS.tokens} />
        {t.setUpKeys}
      </Link>
    </Button>
  );
}

/** What the person sees before they have a station: how to add the first. */
export function NoStations({ t, onAdd }: { t: SessionsCopy; onAdd: () => void }) {
  return (
    <div className={`${CARD} grid max-w-3xl gap-3 p-6`}>
      <h2 className="text-[0.9375rem] font-semibold">{t.emptyStationsTitle}</h2>
      <p className="text-sm text-muted-foreground">{t.emptyStationsBody}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={onAdd}>
          <Icon icon={ACTION_ICONS.add} />
          {t.addStation}
        </Button>
        <SetUpKeysLink t={t} />
      </div>
    </div>
  );
}

/** The stations section: the table of stations, or how to add the first. */
export function Stations(p: StationsProps) {
  return (
    <section aria-label={p.t.stationsLabel} className="grid gap-3">
      {p.stations.length > 0 && <StationsCard {...p} />}
      {p.stations.length === 0 && <NoStations t={p.t} onAdd={p.onAdd} />}
    </section>
  );
}

/** The station's tmux sessions that no Claude Code session runs in, each with a button that closes it. */
function Leftovers({ s, t, onClose }: { s: StationView; t: SessionsCopy; onClose: (c: Closing) => void }) {
  const time = useDates("short");
  return (
    <>
      <p className="text-muted-foreground">{fill(t.leftoversIntro, { n: s.leftovers.length })}</p>
      <ul className="grid gap-2 text-sm">
        {s.leftovers.map(l => (
          <li key={l.name} className="flex items-center justify-between gap-3">
            <span className="font-mono">{fill(t.tmuxName, { name: l.name })}</span>
            <span className="text-muted-foreground">
              {l.created ? fill(t.tmuxSince, { time: time(l.created), n: l.panes }) : ""}{" "}
              <Button type="button" variant="destructive" size="sm" onClick={() => onClose({ station: s, name: l.name })}>
                {t.closeTmux}
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** The header's actions: Start session while a session can start (on a station's page, that station; a presence-only one only over its
 * door in Spanwire's app), and Add station on the page of every station once there is one. */
export function HeaderAction(props: { data: SessionsList; t: SessionsCopy; station?: StationView; canStart: boolean; onAdd: () => void; onStart: () => void }) {
  const { data, t, station, canStart, onAdd, onStart } = props;
  const start = (
    <Button type="button" size="sm" onClick={onStart} disabled={!canStart}>
      <Icon icon={ACTION_ICONS.start} />
      {t.startButton}
    </Button>
  );
  if (station) {
    return station.boundary === "presence" && !canStart ? null : start;
  }
  return (
    <span className="flex flex-wrap justify-end gap-2">
      {canStart && start}
      {data.stations.length > 0 && (
        <Button type="button" variant="secondary" size="sm" onClick={onAdd}>
          <Icon icon={ACTION_ICONS.add} />
          {t.addStation}
        </Button>
      )}
      {data.stations.length > 0 && <SetUpKeysLink t={t} />}
    </span>
  );
}
