// What the Sessions page says about a session or a station, worked out from the live list: its timer, its work, what stopping it would
// lose, and the order and badge of each state.
import type { SessionState, SessionView, StationView } from "@/client/types";
import { count, duration, fill } from "@/components/fill";
import type { SessionsCopy } from "./copy";

/** The states in the order the page counts and filters them. */
export const ORDER: SessionState[] = ["needs_you", "working", "unsaved", "pr_open", "done", "unknown", "stopped"];

/** The badge colour of each state. */
export const BADGE: Record<SessionState, "warning" | "success" | "destructive" | "neutral" | "outline"> = {
  needs_you: "warning",
  working: "success",
  unsaved: "destructive",
  pr_open: "outline",
  done: "neutral",
  unknown: "neutral",
  stopped: "neutral",
};

/** The look of every card on the page. */
export const CARD = "rounded-2xl border border-border bg-card";

/** A session's key in the selection: its station and its id. */
export const sessionKey = (x: SessionView) => `${x.stationId}:${x.sessionId}`;

const ms = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : NaN);

/** How long ago `from` was, as of `now`; empty when there is no time. */
export function since(now: number, from: string | null | undefined, t: SessionsCopy): string {
  const at = ms(from);
  if (Number.isNaN(at)) {
    return "";
  }
  return duration(now - at, t);
}

/** The session's timer: how long it has worked, waited or idled, or why it can't be known. */
export function timerOf(x: SessionView, now: number, t: SessionsCopy): string {
  if (!x.stationOnline) {
    return x.stateReason;
  }
  if (x.stopped) {
    return fill(t.timerStopped, { d: since(now, x.statusSince ?? x.startedAt, t) });
  }
  if (x.state === "working") {
    return fill(t.timerWorking, { d: since(now, x.statusSince ?? x.startedAt, t) });
  }
  if (x.state === "needs_you") {
    return fill(t.timerNeedsYou, { d: since(now, x.statusSince, t) });
  }
  return fill(t.timerIdle, { d: since(now, x.statusSince ?? x.startedAt, t) });
}

/** Where a clone is: its repository and branch, or its path when it has no repository. */
function cloneWhere(c: SessionView["clones"][number]): string {
  if (!c.repo) {
    return c.path;
  }
  const name = c.repo.split("/").pop()!;
  if (!c.branch) {
    return name;
  }
  return `${name} · ${c.branch}`;
}

/** One clone's part of the session's work: what is not saved or pushed, or where it is when it has no pull request; null otherwise. */
function clonePart(c: SessionView["clones"][number], t: SessionsCopy): string | null {
  const where = cloneWhere(c);
  if (c.dirty) {
    return `${count(c.dirty, t.dirtyOne, t.dirty)} · ${where}`;
  }
  if (c.unpushed) {
    return `${count(c.unpushed, t.unpushedOne, t.unpushed)} · ${where}`;
  }
  if (!c.prs.length) {
    return where;
  }
  return null;
}

/** The session's work in one line: its clones, or the reason for its state when no clone says anything. */
export function workOf(x: SessionView, t: SessionsCopy): string {
  const parts = x.clones.map(c => clonePart(c, t)).filter((p): p is string => p !== null);
  if (!parts.length && x.stateReason && x.stationOnline) {
    parts.push(x.stateReason);
  }
  return parts.join(" · ");
}

/** The session's pull requests, each labelled with its repository and number. */
export const prsOf = (x: SessionView) => x.clones.flatMap(c => c.prs.map(p => ({ ...p, label: `${c.repo ?? ""}#${p.number}` })));

/** What a removal that was refused would discard: its commits, its files and its worktree, one line each. */
export function discardsOf(r: { unpushed: number; dirty: number; worktree: string | null }, t: SessionsCopy): string[] {
  return [
    ...(r.unpushed ? [count(r.unpushed, t.unpushedOne, t.unpushed)] : []),
    ...(r.dirty ? [count(r.dirty, t.dirtyOne, t.dirty)] : []),
    ...(r.worktree ? [fill(t.discardWorktree, { path: r.worktree })] : []),
  ];
}

/** What the row offers: Stop while a process runs, Wake while it isn't working, Remove once it is stopped. */
export function actionsOf(x: SessionView): { stop: boolean; wake: boolean; remove: boolean; archive: boolean } {
  return {
    stop: !x.stopped,
    wake: x.stopped || (x.status !== "busy" && x.reportedState !== "working"),
    remove: x.stopped,
    archive: x.stopped && !x.archived,
  };
}

/** What stopping the session would put at stake. */
export function stakeOf(x: SessionView, t: SessionsCopy): string {
  const stakes: Partial<Record<SessionState, string>> = { needs_you: t.stakeNeedsYou, working: t.stakeWorking, pr_open: t.stakePr, done: t.stakeDone };
  if (x.state === "unsaved") {
    return fill(t.stakeUnsaved, { work: workOf(x, t) });
  }
  return stakes[x.state] ?? t.stakeUnknown;
}

/** How many sessions of a presence-only station need the person, the one thing it tells (ADR 0065). */
export function presenceText(n: number, t: SessionsCopy): string {
  if (n === 0) {
    return t.presenceQuiet;
  }
  return n === 1 ? t.presenceNeedsYouOne : fill(t.presenceNeedsYou, { n });
}

/** From this much of its 5-hour limit used on, a station's Claude usage is shown as a warning (#425): where a coordinator stops sessions. */
export const USAGE_WARN = 90;

/** A station's Claude usage as its badge shows it: the two numbers, when each resets, and whether the 5-hour one is high. */
export type UsageLine = { text: string; title: string; high: boolean };

type UsageWindow = { utilization: number; resetsAt: string | null } | null;

/** One window's use in percent, rounded; a dash when Anthropic gave none. */
const percent = (w: UsageWindow, t: SessionsCopy) => (w ? fill(t.claudeUsagePercent, { n: Math.round(w.utilization) }) : "—");
/** How long until a window resets; that it has reset when the time lies past (a reading is up to 30 minutes old); a dash when it gave none. */
const until = (w: UsageWindow, now: number, t: SessionsCopy) => {
  const at = ms(w?.resetsAt);
  if (Number.isNaN(at)) {
    return "—";
  }
  return at <= now ? t.claudeUsageHasReset : fill(t.claudeUsageResetsIn, { d: duration(at - now, t) });
};

/** How much of its Claude login's 5-hour and 7-day limits a station has used (#425); null when it reports none. */
export function usageOf(s: StationView, now: number, t: SessionsCopy): UsageLine | null {
  const u = s.host?.claudeUsage;
  if (!u) {
    return null;
  }
  return {
    text: fill(t.claudeUsage, { five: percent(u.fiveHour, t), seven: percent(u.sevenDay, t) }),
    title: fill(t.claudeUsageResets, { five: until(u.fiveHour, now, t), seven: until(u.sevenDay, now, t), ago: since(now, u.at, t) }),
    high: (u.fiveHour?.utilization ?? 0) >= USAGE_WARN,
  };
}

/** The station's detail column: it needs an update, what it runs (or for a presence-only one, how many sessions need you), or when it was
 * last seen. */
export function stationDetail(s: StationView, now: number, t: SessionsCopy): string {
  if (s.outdatedProtocol !== null) {
    return t.updateStation;
  }
  if (s.online && s.boundary === "presence") {
    return presenceText(s.needsYou, t);
  }
  if (s.online) {
    const detail = fill(s.sessions === 1 ? t.stationDetailOne : t.stationDetail, { os: s.host?.os || t.connected, n: s.sessions });
    return s.host?.runner === "installing" ? `${detail} · ${t.runnerInstalling}` : detail;
  }
  if (s.lastSeenAt) {
    return fill(t.offlineSeen, { ago: since(now, s.lastSeenAt, t) });
  }
  return t.neverConnected;
}

/** What the sessions table's filter shows: all (but the archived), the sessions in one state, or the archived ones (#337). */
export type Filter = SessionState | "all" | "archived";

/** The counts of sessions in each state, and of the archived ones, which count in no state (#337). */
export function countsOf(sessions: SessionView[]): Record<Exclude<Filter, "all">, number> {
  const c = Object.fromEntries([...ORDER, "archived"].map(s => [s, 0])) as Record<Exclude<Filter, "all">, number>;
  for (const x of sessions) {
    c[x.archived ? "archived" : x.state]++;
  }
  return c;
}

/** Whether the filter shows the session: an archived one only under Archived, any other under all and its state. */
const passes = (x: SessionView, filter: Filter) => (filter === "archived" ? x.archived : !x.archived && (filter === "all" || x.state === filter));

/** The line about the task a session was started for (Spanwire #477): where its page is, and who posted it — or, when the hub named no
 * poster, just that a task started it. */
export function taskLineOf(
  task: { path: string; poster: { name: string; person: string } | null },
  t: Pick<SessionsCopy, "startedByTask" | "startedForTask">,
): { href: string; text: string } {
  return { href: task.path, text: task.poster?.name ? fill(t.startedByTask, { name: task.poster.name }) : t.startedForTask };
}

/** A session's address: a driven session's page, where it opens as a conversation; any other its row on its station's page. */
export function sessionHref(x: SessionView): string {
  const station = `/sessions/${encodeURIComponent(x.stationId)}`;
  if (x.kind === "driven") {
    return `${station}/${encodeURIComponent(x.sessionId)}`;
  }
  return `${station}#session-${x.sessionId}`;
}

/** Whether a session matches the search: in its name, first request, station, agent or clones. */
export function sessionMatches(x: SessionView, q: string): boolean {
  const fields = [x.title ?? "", x.name, x.firstRequest ?? "", x.station, x.agent ?? "", ...x.clones.map(c => `${c.repo ?? ""} ${c.branch ?? ""}`)];
  return fields.some(f => f.toLowerCase().includes(q));
}

/** The sessions the filter and the search leave, in the order asked for. */
export function shownOf(sessions: SessionView[], filter: Filter, query: string, descending: boolean): SessionView[] {
  const q = query.trim().toLowerCase();
  const list = sessions.filter(x => passes(x, filter) && (!q || sessionMatches(x, q)));
  if (descending) {
    return [...list].reverse();
  }
  return list;
}

/** A row a notification links to (#session-… or #station-…) stands out (ADR 0053). */
export const LINKED = "scroll-mt-16 target:bg-muted data-[linked=true]:bg-muted";

/** How removing several went (#277): the ones removed, the ones the station kept for work that isn't pushed, and the failures. */
export type RemovedMany = { removed: SessionView[]; kept: SessionView[]; failures: string[] };

/** One removal's answer: removed, kept by the station (refused), or failed with its error. */
type RemoveAnswer = { ok: true; value: { removed: boolean } } | { ok: false; error: string };

/** Removes the sessions one by one with `removeOne`, which never discards: a session the station refuses is kept. */
export async function removeEach(sessions: SessionView[], removeOne: (x: SessionView) => Promise<RemoveAnswer>, t: SessionsCopy): Promise<RemovedMany> {
  const out: RemovedMany = { removed: [], kept: [], failures: [] };
  for (const x of sessions) {
    const r = await removeOne(x);
    if (!r.ok) {
      out.failures.push(fill(t.stopFailedFor, { name: x.name, error: r.error }));
    } else if (r.value.removed) {
      out.removed.push(x);
    } else {
      out.kept.push(x);
    }
  }
  return out;
}

/** The line for the ones removed: by name for one, by count for more, none for none. */
function removedLine(removed: SessionView[], t: SessionsCopy): string {
  if (removed.length === 1) {
    return fill(t.removed, { name: removed[0]!.name });
  }
  if (removed.length) {
    return fill(t.removedMany, { n: removed.length });
  }
  return "";
}

/** What the person is told after removing several: who was removed, who was kept, what failed; ok only when all were removed. */
export function removedNote({ removed, kept, failures }: RemovedMany, t: SessionsCopy): { ok: boolean; text: string } {
  const lines = [removedLine(removed, t)];
  if (kept.length) {
    lines.push(fill(t.keptUnpushed, { names: kept.map(x => x.name).join(", ") }));
  }
  if (failures.length) {
    lines.push(`${t.failed} ${failures.join("; ")}`);
  }
  return { ok: !failures.length && !kept.length, text: lines.filter(Boolean).join(" ") };
}

/** The selected sessions that can be removed now: only those of an online station, as the single row's Remove is disabled offline. */
export function removableOf(sessions: SessionView[]): SessionView[] {
  return sessions.filter(x => x.stationOnline);
}

/** The title of the dialog that removes the selected sessions: one by name, more by count. */
export function removeManyTitle(sessions: SessionView[], t: SessionsCopy): string {
  if (sessions.length === 1) {
    return fill(t.removeTitle, { name: sessions[0]!.name });
  }
  return fill(t.removeTitleMany, { n: sessions.length });
}

/** Its confirm button: one by name, more by count. */
export function removeManyConfirm(sessions: SessionView[], t: SessionsCopy): string {
  if (sessions.length === 1) {
    return fill(t.removeConfirm, { name: sessions[0]!.name });
  }
  return fill(t.removeConfirmMany, { n: sessions.length });
}
