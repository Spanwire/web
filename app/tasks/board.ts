// The task board's logic (#453, Spanwire ADR 0090), apart from its markup: the three groups, a task's first lines, its holder's session
// (whether that needs the person is read live from the session, never from the task), since when it is where it is, why an open task
// waits, with the way to the setting that would start it, and an agent's room for another task (#490) as one line of that setting.
import type { CodingAgent, SessionState, SessionView, Task, TaskState, TaskWaiting } from "@/client/types";
import type { Copy } from "@/components/copy";
import { fill } from "@/components/fill";

/** The tasks' copy. */
export type TasksCopy = Copy["tasks"];

/** The board's groups: open tasks wait, claimed ones are in progress, the rest are finished. */
export type Group = "waiting" | "working" | "finished";
/** The groups in the order the board shows them. */
export const GROUPS: Group[] = ["waiting", "working", "finished"];

const GROUP_OF: Record<TaskState, Group> = { open: "waiting", claimed: "working", done: "finished", failed: "finished", cancelled: "finished" };

/** When a task came to where it is: posted, claimed or finished. */
export function sinceOf(t: Pick<Task, "state" | "created_at" | "claimed_at" | "finished_at">): string {
  if (t.state === "open") {
    return t.created_at;
  }
  return (t.state === "claimed" ? t.claimed_at : t.finished_at) ?? t.created_at;
}

const older = (a: Task, b: Task) => sinceOf(a).localeCompare(sinceOf(b));

/** The tasks by group: waiting ones oldest first (the next to start on top), the others newest first. */
export function grouped(tasks: Task[]): Record<Group, Task[]> {
  const g: Record<Group, Task[]> = { waiting: [], working: [], finished: [] };
  for (const t of tasks) {
    g[GROUP_OF[t.state]].push(t);
  }
  g.waiting.sort(older);
  g.working.sort((a, b) => older(b, a));
  g.finished.sort((a, b) => older(b, a));
  return g;
}

/** The first `n` lines of a text that hold anything, trimmed. */
export const firstLines = (text: string, n = 3): string =>
  text
    .split("\n")
    .map(l => l.trim())
    .filter(Boolean)
    .slice(0, n)
    .join("\n");

/** A session's page. */
export const sessionHref = (stationId: string, sessionId: string) => `/sessions/${encodeURIComponent(stationId)}/${encodeURIComponent(sessionId)}`;

/** How a task names its poster (Spanwire #477): an agent's name with the person behind it in brackets when they differ; a person's own
 * task names them once. */
export function posterName(p: { name: string; person: string }): string {
  return p.name === p.person ? p.name : `${p.name} (${p.person})`;
}

/** The session a task's holder works in, where the viewer may see it: its page, its station, and its live state (null when not listed live). */
export type HolderSession = { href: string; state: SessionState | null; station: string };

/** The holder's session, from the task's holder and the live sessions; null when the task names none the viewer may open. */
export function holderSession(t: Pick<Task, "holder">, sessions: SessionView[]): HolderSession | null {
  const station = t.holder?.station;
  const id = t.holder?.session;
  if (!station || !id) {
    return null;
  }
  const live = sessions.find(x => x.stationId === station.id && x.sessionId === id);
  return { href: sessionHref(station.id, id), state: live?.state ?? null, station: live?.station ?? station.name };
}

/** How a claimed task's holder is doing: needs you or working (read live), else stopped without a result (the hub's stalled_at), else unsaid. */
export type HolderLook = "needs_you" | "working" | "stalled" | null;

/** How a claimed task's holder is doing; a session woken since it stalled counts as it is now. */
export function holderLook(t: Pick<Task, "state" | "stalled_at">, session: HolderSession | null): HolderLook {
  if (t.state !== "claimed") {
    return null;
  }
  if (session?.state === "needs_you" || session?.state === "working") {
    return session.state;
  }
  return t.stalled_at ? "stalled" : null;
}

/** The stations a waiting reason names, as words. */
const names = (w: TaskWaiting) => w.stations.map(s => s.name).join(", ");

/** One busy station's line: how many tasks it runs of how many at once, or, when it runs automatic or its load is unknown, why it is slow. */
function busyStation(s: TaskWaiting["stations"][number], x: TasksCopy["waiting"]): string {
  if (s.why === null || s.why === "tasks") {
    return typeof s.atOnce === "number"
      ? fill(x.busyOne, { name: s.name, running: s.running, atOnce: s.atOnce })
      : fill(x.busyCount, { name: s.name, running: s.running });
  }
  return fill(x.busyWhy[s.why], { name: s.name });
}

/** Why an open task waits, in the reader's language. */
export function waitingText(w: TaskWaiting, t: TasksCopy): string {
  const x = t.waiting;
  switch (w.reason) {
    case "offline":
      return w.detail ?? (w.stations.length ? fill(x.offlineNamed, { stations: names(w) }) : x.offline);
    case "busy":
      return w.detail !== null && w.stations.every(s => s.why === null)
        ? fill(x.busy, { stations: w.detail })
        : fill(x.busy, { stations: w.stations.map(s => busyStation(s, x)).join(", ") });
    case "refused":
      return fill(x.refused, { stations: names(w), detail: w.detail ?? "" });
    default:
      return x[w.reason];
  }
}

/** A station's settings, opened at its setting for tasks. */
export const taskSettingsHref = (stationId: string) => `/sessions/${encodeURIComponent(stationId)}?settings=tasks`;

/** Where to go when no station takes tasks: the settings of the stations it names, else the Stations page; and for the reasons about
 * an agent's tasks, the account's setting for them (Spanwire #477). */
export function waitingLinks(w: TaskWaiting, t: TasksCopy): { href: string; label: string }[] {
  if (w.reason === "agent_limit" || w.reason === "agent_tasks_off") {
    return [{ href: "/account", label: t.accountSettings }];
  }
  if (w.reason !== "tasks_off") {
    return [];
  }
  if (!w.stations.length) {
    return [{ href: "/sessions", label: t.stations }];
  }
  return w.stations.map(s => ({ href: taskSettingsHref(s.id), label: fill(t.turnOnTasks, { station: s.name }) }));
}

/** One line of a station's setting about an agent's room for another task (#490): null when the agent has no room to report, or none and no words for it. */
export function roomLine(agent: CodingAgent, w: TasksCopy["setting"]): string | null {
  const { room } = agent;
  if (!room) {
    return null;
  }
  if (room.free) {
    return fill(w.roomTakes, { name: agent.name });
  }
  const why = room.why && room.why !== "tasks" ? w.roomWhy[room.why] : undefined;
  if (why) {
    return fill(why, { name: agent.name });
  }
  return room.reason ? fill(w.roomBusy, { name: agent.name, reason: room.reason }) : null;
}
