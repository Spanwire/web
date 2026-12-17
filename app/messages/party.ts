// The chat's parties on the client: an agent by name and owner, and its key; the same as the hub's (backend/domain/chat.ts), kept here
// because the UI knows the hub only from its API (#316).
import type { Conversation, Party } from "@/client/types";

/** The key of a party: its agent and its owner. */
export const keyOf = (p: Party): string => `${p.agent}@${p.person}`;

/** Where a conversation opens: a driven session's page when the agent is one of the person's sessions (its messages show there, one
 * conversation with its prompts), else the chat with the agent. */
export const conversationHref = (c: { key: string; session: { station: string; session: string } | null }): string =>
  c.session ? `/sessions/${encodeURIComponent(c.session.station)}/${encodeURIComponent(c.session.session)}` : `/messages?with=${encodeURIComponent(c.key)}`;

/** The person's driven sessions by the agent each works as: where a conversation with that agent is (ADR 0059). */
export function sessionsByAgent(
  sessions: { agent?: string | null; kind: string; stationId: string; sessionId: string }[],
): Map<string, Conversation["session"]> {
  const by = new Map<string, Conversation["session"]>();
  for (const x of sessions) {
    if (x.agent && x.kind === "driven") {
      by.set(x.agent, { station: x.stationId, session: x.sessionId });
    }
  }
  return by;
}
