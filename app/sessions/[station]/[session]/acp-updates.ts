// A hub session's updates as the view takes them, and the prompts a broken connection may have lost.
import type { SessionNotification, SessionUpdate } from "@agentclientprotocol/sdk";
import { markOf, type PromptBlock } from "./prompt";

// The `_meta` keys of the hub's ACP endpoint (Spanwire's live.md).
/** On session/load: only the newest that many history entries. */
export const META_LIMIT = "spanwire.app/limit";
/** On its answer: the cursor of the older entries. */
export const META_BEFORE = "spanwire.app/before";
/** On an update of a subagent's: its session id. */
export const META_SUBAGENT = "spanwire.app/subagent";
/** On the note of who answered a prompt. */
export const META_ANSWERED = "spanwire.app/answered";
/** On a prompt's error when whether its turn ended is not known. */
export const META_TURN_END = "spanwire.app/turnEnd";

/** An update as a notification of `sessionId`, or of the subagent whose it is. */
export function updateOf(sessionId: string, update: unknown, meta: unknown): SessionNotification {
  const sub = (meta as Record<string, unknown> | null | undefined)?.[META_SUBAGENT];
  return { sessionId: typeof sub === "string" ? sub : sessionId, update: update as SessionUpdate };
}

/** Whether an update is the hub's note of who answered a prompt: the page says that from the session's answers instead. */
export const isAnsweredNote = (update: SessionUpdate) => Boolean((update as { _meta?: Record<string, unknown> })._meta?.[META_ANSWERED]);

const markOfUpdate = (u: SessionUpdate) => (u.sessionUpdate === "user_message_chunk" ? markOf([u.content as PromptBlock]) : null);

/**
 * Which of the prompts sent into a broken connection the history doesn't hold. A page that ends before any prompt, with older ones to
 * read, can't say.
 */
export function missingFrom(sent: PromptBlock[][], page: SessionNotification[], before: string | null): PromptBlock[][] {
  const held = page.map(n => markOfUpdate(n.update)).filter(m => m !== null);
  return before !== null && !held.length ? [] : sent.filter(p => !held.includes(markOf(p) ?? ""));
}
