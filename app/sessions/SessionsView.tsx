// The Sessions page (docs: the station-hub design): stations, starting a session, the sessions table with filters, selection, stop, wake
// and remove (one or the selected), tmux leftovers, adding a station. It starts from the server's list and stays live through /api/live/sessions.
// How an action went shows as a toast, and stays in the notification center (ADR 0053).
import { useDates } from "next-app-kit-ui";
import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import type { LocalStation } from "@/client/local";
import { useLocalStations } from "@/client/local";
import type { SessionView, SessionsList, StationView, WorkspaceChoices } from "@/client/types";
import { fill } from "@/components/fill";
import { NAV_ICONS } from "@/components/icons";
import { PageHeader } from "@/components/shell/PageHeader";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/shell/Toasts";
import { AddStation } from "./AddStation";
import { useLiveSessions, type Live } from "./live-sessions";
import { stop } from "./actions";
import type { SessionsCopy } from "./copy";
import { RemoveDialog, RemoveManyDialog, WakeDialog, type Removing } from "./SessionActions";
import { SettingsDialog } from "./StationSettings";
import { ReissueDialog } from "./Reissue";
import { CloseTmuxDialog, Dialog, RevokeDialog, StopDialog, type Closing, type Say } from "./SessionDialogs";
import { type SessionsFilter } from "./SessionsFilterBar";
import { CARD, countsOf, removableOf, shownOf, type Filter } from "./session-text";
import { archiveMany } from "./useArchive";
import { StartForm, type StartAgent } from "./StartForm";
import { HeaderAction, stationActsOf } from "./StationParts";
import { EveryStation, OneStation } from "./StationsPage";
import { joinStations, startsOverDoor, startsThroughHub } from "./joined-stations";

type Agent = StartAgent;
type Org = { id: string; name: string };

/**
 * The row a notification links to (#session-<id> or #station-<id>, ADR 0053), scrolled to and marked: a session by its id or its short
 * id, since a start's notification only knows the short one. Looked for again as the live list fills.
 */
function useLinkedRow(ready: number) {
  useEffect(() => {
    const hash = decodeURIComponent(window.location.hash.slice(1));
    if (!/^(session|station)-/.test(hash)) {
      return;
    }
    const short = hash.startsWith("session-") ? hash.slice("session-".length) : "";
    const row = document.getElementById(hash) ?? (short ? document.querySelector<HTMLElement>(`[data-short="${CSS.escape(short)}"]`) : null);
    if (row && row.dataset.linked !== "true") {
      row.dataset.linked = "true";
      row.scrollIntoView({ block: "center" });
    }
  }, [ready]);
}

/** The time now, a new one every 15 seconds, for the timers; the server's until the first tick, so the browser hydrates the server's text. */
function useNow(server: number) {
  const [now, setNow] = useState(server);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(tick);
  }, []);
  return now;
}

/** The search, state filter and order of the sessions table, and the sessions they leave. */
function useSessionsFilter(sessions: SessionView[]) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [descending, setDescending] = useState(false);
  const counts = useMemo(() => countsOf(sessions), [sessions]);
  const shown = useMemo(() => shownOf(sessions, filter, query, descending), [sessions, filter, query, descending]);
  const view: SessionsFilter = { filter, setFilter, query, setQuery, descending, setDescending };
  return { view, counts, shown };
}

/**
 * The page's header (ADR 0059): its title, "connecting" until the first list is in, and Add station (Start session on a station's page) as
 * its action. What needs the person is in the side bar's Needs you.
 */
type TabProps = { data: SessionsList; live: Live; t: SessionsCopy; station?: StationView; canStart: boolean; onAdd: () => void; onStart: () => void };

/** Whether a session can start anywhere: on an online station of the hub's, or over one of this machine's doors. */
const canStart = (stations: StationView[], doors: LocalStation[] | null) =>
  joinStations(stations, doors).some(j => startsOverDoor(j) || startsThroughHub(j.hub));

/** The page's tab: a station's name on its own page (a tab of its own), the area's title on the list of every station. */
function Tab(props: TabProps) {
  const { data, live, t, station } = props;
  const connecting = live === "connecting" && !data.sessions.length && !data.stations.length;
  return (
    <PageHeader
      title={station ? station.name : t.title}
      icon={NAV_ICONS.stations}
      area={!station}
      extra={connecting ? <output className="text-[12px] text-muted-foreground">{t.connecting}</output> : undefined}
      actions={<HeaderAction {...props} />}
    />
  );
}

/** The alert once the live updates are lost: since when the list is old, and a button that reconnects. */
function Lost({ updated, reconnect, t }: { updated: number; reconnect: () => void; t: SessionsCopy }) {
  const time = useDates("short");
  return (
    <div className={`${CARD} grid max-w-3xl gap-3 p-5`} role="alert">
      <h2 className="text-[0.9375rem] font-semibold">{t.lostTitle}</h2>
      <p className="text-muted-foreground">{fill(t.lostBody, { time: time(updated) })}</p>
      <div>
        <Button type="button" variant="secondary" onClick={reconnect}>
          {t.reconnect}
        </Button>
      </div>
    </div>
  );
}

/** The sessions' dialogs: which sessions are about to stop or be removed, which one is woken or removed. */
function useSessionDialogs() {
  const [toStop, setToStop] = useState<SessionView[]>([]);
  const [toRemove, setToRemove] = useState<SessionView[]>([]);
  const [waking, setWaking] = useState<SessionView | null>(null);
  const [removing, setRemoving] = useState<Removing | null>(null);
  return { toStop, setToStop, toRemove, setToRemove, waking, setWaking, removing, setRemoving };
}

/** The dialogs' state: the sessions' ones, which station's settings are open, which is given a new install command, revoked or has a leftover closed, and whether one works. */
function useDialogs(add: boolean, start: boolean, settings: StationView | null) {
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(add);
  // Start session's dialog: null while closed, else the station chosen as it opens ("" for the first that can start).
  const [starting, setStarting] = useState<string | null>(start ? "" : null);
  const [reissuing, setReissuing] = useState<StationView | null>(null);
  const [revoking, setRevoking] = useState<StationView | null>(null);
  const [closing, setClosing] = useState<Closing | null>(null);
  const [configuring, setConfiguring] = useState<StationView | null>(settings);
  function addStation() {
    setAdding(true);
  }
  return {
    ...useSessionDialogs(),
    ...{ busy, setBusy, adding, setAdding, reissuing, setReissuing, revoking, setRevoking },
    ...{ closing, setClosing, configuring, setConfiguring, starting, setStarting },
    // Opened from the task board (#453): the settings take the focus at their setting for tasks.
    focusTasks: settings !== null,
    addStation,
  };
}

type Note = { ok: boolean; text: string };
type Dialogs = ReturnType<typeof useDialogs>;

/** Stops the sessions one by one; the failures, one line each. */
async function stopAll(toStop: SessionView[], t: SessionsCopy) {
  const failures: string[] = [];
  for (const x of toStop) {
    const r = await stop({ stationId: x.stationId, sessionId: x.sessionId });
    if (!r.ok) {
      failures.push(fill(t.stopFailedFor, { name: x.name, error: r.error }));
    }
  }
  return failures;
}

/** What the person is told after stopping: the failures, or that the sessions stopped. */
function stoppedNote(toStop: SessionView[], failures: string[], t: SessionsCopy): Note {
  if (failures.length) {
    return { ok: false, text: `${t.failed} ${failures.join("; ")}` };
  }
  if (toStop.length === 1) {
    return { ok: true, text: fill(t.stopped, { name: toStop[0]!.name }) };
  }
  return { ok: true, text: fill(t.stoppedMany, { n: toStop.length }) };
}

/** Stops the sessions the stop dialog names, clears the selection and says how it went. */
async function stopSessions(d: Dialogs, t: SessionsCopy, clearSelection: () => void, say: Say) {
  d.setBusy(true);
  const failures = await stopAll(d.toStop, t);
  d.setBusy(false);
  clearSelection();
  const note = stoppedNote(d.toStop, failures, t);
  say(note.ok, note.text);
  d.setToStop([]);
}

type DialogsProps = {
  d: Dialogs;
  stopNow: () => void;
  clearSelection: () => void;
  setData: Dispatch<SetStateAction<SessionsList>>;
  say: Say;
  t: SessionsCopy;
  orgs: Org[];
  maxText: number;
  /** The person's stations, whose machines the station settings' Machine field offers to pick from (#484). */
  stations: StationView[];
};

/** The page's dialogs, each open while its part of `d` names something. */
function SessionsDialogs({ d, stopNow, clearSelection, setData, say, t, orgs, maxText, stations }: DialogsProps) {
  return (
    <>
      <StopDialog toStop={d.toStop} busy={d.busy} onClose={() => d.setToStop([])} onStop={stopNow} t={t} />
      <WakeDialog waking={d.waking} setWaking={d.setWaking} say={say} maxText={maxText} t={t} />
      <RemoveDialog removing={d.removing} setRemoving={d.setRemoving} say={say} t={t} />
      <RemoveManyDialog toRemove={d.toRemove} setToRemove={d.setToRemove} onDone={clearSelection} say={say} t={t} />
      <ReissueDialog reissuing={d.reissuing} setReissuing={d.setReissuing} t={t} />
      <RevokeDialog revoking={d.revoking} setRevoking={d.setRevoking} setData={setData} say={say} t={t} />
      <CloseTmuxDialog closing={d.closing} setClosing={d.setClosing} busy={d.busy} setBusy={d.setBusy} say={say} t={t} />
      <SettingsDialog
        configuring={d.configuring}
        setConfiguring={d.setConfiguring}
        stations={stations}
        setData={setData}
        onReissue={d.setReissuing}
        say={say}
        t={t}
        focusTasks={d.focusTasks}
      />
      <AddStation open={d.adding} onClose={() => d.setAdding(false)} t={t} orgs={orgs} />
    </>
  );
}

type Props = {
  initial: SessionsList;
  /** The server's time now, which the page's timers start from: the browser's own would write other minutes than the server's HTML. */
  now: number;
  t: SessionsCopy;
  agents: Agent[];
  choices: WorkspaceChoices;
  orgs: Org[];
  maxText: number;
  /** The station whose tab this is; without one, every station (the area's page). */
  station?: string;
  /** Whether Add station is open as the page opens (`?add=station`). */
  add?: boolean;
  /** Whether Start session is open as the page opens (`?start=session`, the side bar's New → Session). */
  start?: boolean;
  /** Whether the station's settings are open at its setting for tasks as its tab opens (`?settings=tasks`, from the task board, #453). */
  settings?: boolean;
};

/** The live list, narrowed to one station on its tab. */
function useScoped(initial: SessionsList, station: string | undefined) {
  const live = useLiveSessions(initial);
  const data = useMemo(
    () =>
      station ? { stations: live.data.stations.filter(s => s.id === station), sessions: live.data.sessions.filter(x => x.stationId === station) } : live.data,
    [live.data, station],
  );
  return { ...live, data };
}

/** Start session as a dialog: the start form, for the station of the tab it is on, else every station; closed once it has started. */
function StartDialog({
  d,
  t,
  stations,
  doors,
  single,
  agents,
  choices,
  maxText,
  say,
}: {
  d: Dialogs;
  t: SessionsCopy;
  stations: StationView[];
  doors: LocalStation[] | null;
  single: boolean;
  agents: Agent[];
  choices: WorkspaceChoices;
  maxText: number;
  say: Say;
}) {
  const done: Say = (ok, text) => {
    say(ok, text);
    if (ok) {
      d.setStarting(null);
    }
  };
  return (
    <Dialog open={d.starting !== null} onClose={() => d.setStarting(null)} labelledBy="new-h">
      <StartForm
        key={d.starting ?? ""}
        t={t}
        stations={stations}
        doors={doors}
        first={d.starting ?? ""}
        single={single}
        agents={agents}
        choices={choices}
        maxText={maxText}
        onDone={done}
        plain
      />
    </Dialog>
  );
}

/** What the page's parts share (useBody). */
export type Body = ReturnType<typeof useBody>;

/** Everything the page's parts share: the live list, the filters, the selection and the dialogs. */
function useBody({ initial, now: server, t, choices, station, add = false, start = false, settings = false }: Props) {
  const { data, setData, live, updated, reconnect } = useScoped(initial, station);
  const now = useNow(server);
  const sessions = data.sessions;
  const filtered = useSessionsFilter(sessions);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const say = useToast();
  useLinkedRow(data.sessions.length + data.stations.length);
  const d = useDialogs(add, start, (settings && initial.stations.find(s => s.id === station)) || null);
  const doors = useLocalStations();
  const clearSelection = () => setSelected(new Set());
  const stopNow = () => stopSessions(d, t, clearSelection, say);
  const table = { ...filtered, sessions, now, t, choices: choices.workspaces, stations: data.stations, selected, setSelected };
  const stationActs = stationActsOf(d, say, t);
  const removeMany = (xs: SessionView[]) => d.setToRemove(removableOf(xs));
  const onArchiveMany = (xs: SessionView[]) => archiveMany(removableOf(xs), t, clearSelection, say, data.stations);
  const onRemove = (x: SessionView) => d.setRemoving({ session: x, step: "confirm", refusal: null, error: null });
  return { data, setData, live, updated, reconnect, now, table, say, d, doors, stopNow, clearSelection, stationActs, onRemove, removeMany, onArchiveMany };
}

/** The Sessions page itself: the live list of stations and sessions, and everything the person does with them. */
export function SessionsView(props: Props) {
  const { t, agents, choices, orgs, maxText, station } = props;
  const b = useBody(props);
  const { data, d } = b;
  return (
    <>
      <Tab
        data={data}
        live={b.live}
        t={t}
        station={data.stations[0] && station ? data.stations[0] : undefined}
        onAdd={d.addStation}
        canStart={canStart(data.stations, b.doors)}
        onStart={() => d.setStarting("")}
      />
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 px-5 py-4 max-nav:px-3" data-testid="sessions" data-live={b.live}>
        {b.live === "lost" && <Lost updated={b.updated} reconnect={b.reconnect} t={t} />}
        {station ? <OneStation b={b} t={t} /> : <EveryStation b={b} t={t} />}
        <StartDialog d={d} t={t} stations={data.stations} doors={b.doors} single={!!station} agents={agents} choices={choices} maxText={maxText} say={b.say} />
        <SessionsDialogs
          d={d}
          stopNow={b.stopNow}
          clearSelection={b.clearSelection}
          setData={b.setData}
          say={b.say}
          t={t}
          orgs={orgs}
          maxText={maxText}
          stations={data.stations}
        />
      </div>
    </>
  );
}
