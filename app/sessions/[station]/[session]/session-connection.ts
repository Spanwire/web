// The session view's one seam (Spanwire/web #15, #16): the view is an ACP client of one session. It reads the session's history with
// `load`, hears what comes live through `sessionUpdate`, is asked for permission through `requestPermission`, and prompts, cancels and
// sets the mode on the agent. The view knows ACP's messages and nothing of how they travel: over the hub's ACP endpoint
// (acp-connection.ts), or over this machine's local door (local-connection.ts).
import type { RequestPermissionRequest, RequestPermissionResponse, SessionNotification, SessionUpdate } from "@agentclientprotocol/sdk";
import type { StreamState } from "@/client/hub";
import type { OpenRequest } from "@/client/types";
import type { Done } from "../../run-as";
import type { PromptBlock } from "./prompt";

/** What the session is now and the requests it waits on. */
export type State = { session: import("@/client/types").DrivenView; requests: OpenRequest[] };

/** What the view is to the connection: ACP's client, plus the session's state for the control room around the conversation. */
export type SessionClient = {
  /** An update that came live, after the history `load(null)` answered. */
  sessionUpdate: (n: SessionNotification) => void;
  /** A permission prompt the session waits on; `signal` aborts when it no longer does (answered elsewhere, or gone). */
  requestPermission: (r: RequestPermissionRequest, signal: AbortSignal) => Promise<RequestPermissionResponse>;
  /** The session's state and the questions it waits on, as the hub sends them. */
  state: (s: State) => void;
  /** How the live part goes: connecting, live or lost. */
  live: (s: StreamState) => void;
  /** The history has to be read again (after a reconnect, or messages were missed): the view calls `load(null)` once more. */
  reset: () => void;
  /** How sending the person's answer to a permission prompt went: taken by the session, or refused with its error. */
  answered: (r: Done<unknown>) => void;
  /** A request the session waited on was answered, here or on another client, by whom (null: the hub doesn't know); the first answer wins. */
  taken: (request: string, by: string | null) => void;
  /** The agent refused a prompt, with its error. */
  refused: (error: string) => void;
  /** The view's words for the errors a connection makes itself; the hub's and the agent's come as they are. */
  words: { offline: string; hubRefused: (status?: number) => string };
};

/**
 * One page of the history: its updates, oldest first, and the cursor of the page before it (null: this is the start). `unconfirmed` are
 * prompts sent into a connection that broke which the history read after it doesn't hold.
 */
export type HistoryLoad = { updates: SessionNotification[]; before: string | null; unconfirmed: PromptBlock[][] };

/** What the view asks of the session. */
export type SessionAgent = {
  /** The newest page of the history (null), or the page before `before`; the newest one also starts what comes live after it. */
  load: (before: string | null) => Promise<Done<HistoryLoad>>;
  /** Hands the prompt to the session; what the agent answers to it comes as updates, a refusal to `refused`. */
  prompt: (prompt: PromptBlock[]) => Promise<Done<unknown>>;
  cancel: () => Promise<Done<unknown>>;
  setMode: (mode: string) => Promise<Done<unknown>>;
};

/** A connection to one session: its agent, and `close`, which stops following it and withdraws what it still asks. */
export type SessionConnection = { agent: SessionAgent; close: () => void };

/** Whether a request of the session's state is a permission prompt still to be answered. */
export const isOpenPermission = (q: OpenRequest) => q.kind === "permission" && !q.answeredBy;

/** A prompt as the updates the session's history will hold it as: one for each block, under one messageId, so it stays apart from the prompt before (#298). */
export function promptUpdates(prompt: PromptBlock[]): SessionUpdate[] {
  const messageId = crypto.randomUUID();
  return prompt.map(content => ({ sessionUpdate: "user_message_chunk", content, messageId }));
}
