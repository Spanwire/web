// The side bar's lists (ADR 0059), from the person's sessions and chats as the hub's live streams give them: the sessions by state, the
// newest move first, then the chats that are not a session's.
import type { DoorSession, LocalStation } from "@/client/local";
import type { Conversation, SessionView } from "@/client/types";
import type { Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { HELD_ID, heldOf } from "@/app/sessions/local-approve";
import { localHrefOf, needsYou, offHubSessions } from "@/app/sessions/local-take-over";
import { labelOf, sessionHref } from "@/app/sessions/session-text";
import type { Place } from "./nav";
import type { SideGroups, SideItem } from "./SideLists";

/** The side bar's groups, and where New session goes. */
export type SideLists = { groups: SideGroups; newSession: string };

/** What a session's row shows at its end: waiting on the person, unsaved work, working, or nothing. */
function markOf(x: SessionView): SideItem["mark"] {
  if (x.state === "needs_you") {
    return "waits";
  }
  if (x.state === "unsaved") {
    return "unsaved";
  }
  return x.state === "working" ? "working" : undefined;
}

/** When a session last moved: its state's start, else its own. */
const movedAt = (x: SessionView) => Date.parse(x.statusSince ?? x.startedAt ?? "") || 0;

/** A chat as a side bar row: the agent it is with, a dot while something in it is unread. */
const chatItem = (c: Conversation): SideItem => ({
  href: `/messages?with=${encodeURIComponent(c.key)}`,
  name: c.agent,
  kind: "chat",
  mark: c.unread ? "unread" : undefined,
});

/** Which of the side bar's groups a session is in, by its state. */
function groupOf(x: SessionView): Exclude<keyof SideGroups, "chats"> {
  if (x.state === "needs_you" || x.state === "unsaved") {
    return "needsYou";
  }
  if (x.state === "working") {
    return "working";
  }
  return x.state === "stopped" ? "stopped" : "idle";
}

/** A session of this machine that needs the person, as a Needs you row marked as local (#366): read only from its door. */
function localItem(station: string, x: DoorSession, t: Copy): SideItem {
  const state = x.state === "unsaved" ? "unsaved" : "needs_you";
  return {
    href: localHrefOf(station, x),
    name: x.name || x.shortId,
    kind: "session",
    mark: state === "unsaved" ? "unsaved" : "waits",
    label: t.sessions[`state_${state}`],
    terminal: x.kind !== "driven",
    local: true,
  };
}

/** A send held for the person's approval (#378), under Needs you: to the list of them on the Stations page. */
function heldItem(agent: string, t: Copy): SideItem {
  return {
    href: `/sessions#${HELD_ID}`,
    name: fill(t.sessions.heldNeedsYou, { agent }),
    kind: "session",
    mark: "waits",
    label: t.sessions.heldTitle,
    local: true,
  };
}

/**
 * The side bar's lists from the person's sessions and chats; in Spanwire's app with this machine's sessions that need the person under Needs
 * you, those the hub doesn't have (`doors`).
 */
export function sideLists(
  sessions: SessionView[],
  chats: Conversation[],
  stations: { id: string; online: boolean }[],
  t: Copy,
  doors: LocalStation[] | null = null,
): SideLists {
  const groups: SideGroups = { needsYou: [], working: [], idle: [], stopped: [], chats: [] };
  // An archived session (#337) is out of every group: the Archived filter on its station's table lists it.
  for (const x of sessions.filter(s => !s.archived).sort((a, b) => movedAt(b) - movedAt(a))) {
    groups[groupOf(x)].push({
      href: sessionHref(x),
      name: labelOf(x),
      kind: "session",
      mark: markOf(x),
      label: t.sessions[`state_${x.state}`],
      terminal: x.kind !== "driven",
    });
  }
  for (const { held } of heldOf(doors)) {
    groups.needsYou.push(heldItem(held.agent, t));
  }
  for (const { station, x } of offHubSessions(doors).filter(({ x }) => needsYou(x))) {
    groups.needsYou.push(localItem(station, x, t));
  }
  groups.chats = chats
    .filter(c => !c.session)
    .sort((a, b) => (Date.parse(b.last.at) || 0) - (Date.parse(a.last.at) || 0))
    .map(chatItem);
  return { groups, newSession: newSessionOf(stations, doors) };
}

/**
 * Where New → Session goes: the start form on the first online station's tab; in Spanwire's app without one, the start form on the page of
 * every station, which has this machine's stations (#364); else adding a station.
 */
function newSessionOf(stations: { id: string; online: boolean }[], doors: LocalStation[] | null): string {
  const online = stations.find(s => s.online);
  if (online) {
    return `/sessions/${encodeURIComponent(online.id)}?start=session`;
  }
  return doors?.some(s => s.door === "open") ? "/sessions?start=session" : "/sessions?add=station";
}

/** The address of what is open, so the side bar marks its row: a session's page. */
export const hereOf = (p: Place) =>
  p.stationId && p.sessionId ? `/sessions/${encodeURIComponent(p.stationId)}/${encodeURIComponent(p.sessionId)}` : undefined;
