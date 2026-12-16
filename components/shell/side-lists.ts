// The side bar's lists (ADR 0059), from the person's sessions and chats as the hub's live streams give them: the sessions by state, the
// newest move first, then the chats that are not a session's.
import type { Conversation, SessionView } from "@/client/types";
import type { Copy } from "@/components/copy";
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

/** The side bar's lists from the person's sessions and chats. */
export function sideLists(sessions: SessionView[], chats: Conversation[], stations: { id: string; online: boolean }[], t: Copy): SideLists {
  const groups: SideGroups = { needsYou: [], working: [], idle: [], stopped: [], chats: [] };
  for (const x of [...sessions].sort((a, b) => movedAt(b) - movedAt(a))) {
    groups[groupOf(x)].push({
      href: sessionHref(x),
      name: labelOf(x),
      kind: "session",
      mark: markOf(x),
      label: t.sessions[`state_${x.state}`],
      terminal: x.kind !== "driven",
    });
  }
  groups.chats = chats
    .filter(c => !c.session)
    .sort((a, b) => (Date.parse(b.last.at) || 0) - (Date.parse(a.last.at) || 0))
    .map(chatItem);
  const online = stations.find(s => s.online);
  return { groups, newSession: online ? `/sessions/${encodeURIComponent(online.id)}?start=session` : "/sessions?add=station" };
}

/** The address of what is open, so the side bar marks its row: a session's page. */
export const hereOf = (p: Place) =>
  p.stationId && p.sessionId ? `/sessions/${encodeURIComponent(p.stationId)}/${encodeURIComponent(p.sessionId)}` : undefined;
