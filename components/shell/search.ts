// The side bar's search (ADR 0059): while the person types, the sessions and the messages that match, a few of each, through the hub's
// API (#316). Enter still opens every matching message on the Messages page.
import { call } from "@/client/hub";
import type { SessionView } from "@/client/types";
import { conversationHref, keyOf, sessionsByAgent } from "@/app/messages/party";
import { labelOf, sessionHref, sessionMatches } from "@/app/sessions/session-text";

/** How many of each kind the search shows. */
const SHOWN = 6;

/** A session the search found: where it opens, its name, its station and its state, or archived for an archived one (#337). */
export type FoundSession = { href: string; name: string; station: string; state: SessionView["state"] | "archived" };
/** A message the search found: the chat it opens, who it is with, its text and when. */
export type FoundMessage = { id: string; href: string; with: string; text: string; at: string };
/** What the search found. */
export type Found = { sessions: FoundSession[]; messages: FoundMessage[] };

const NOTHING: Found = { sessions: [], messages: [] };

/** The sessions and messages that match `query` for the person `you` (their handle) among `all` their sessions. */
export async function searchEverything(query: string, you: string, all: SessionView[]): Promise<Found> {
  const q = query.trim();
  if (!q) {
    return NOTHING;
  }
  const found = await call("searchMessages", { query: { query: q, limit: SHOWN } });
  // A message with one of the person's driven sessions opens that session's page, where its conversation is.
  const driven = sessionsByAgent(all);
  const sessions = all.filter(x => sessionMatches(x, q.toLowerCase())).slice(0, SHOWN);
  const messages = found.ok ? found.value.messages : [];
  return {
    sessions: sessions.map(x => ({ href: sessionHref(x), name: labelOf(x), station: x.station, state: x.archived ? "archived" : x.state })),
    messages: messages.map(m => {
      const mine = m.from === you && m.from_person === you;
      const other = mine ? { agent: m.to, person: m.to_person } : { agent: m.from, person: m.from_person };
      const session = other.person === you ? (driven.get(other.agent) ?? null) : null;
      return { id: m.id, href: conversationHref({ key: keyOf(other), session }), with: other.agent, text: m.text, at: m.created_at };
    }),
  };
}
