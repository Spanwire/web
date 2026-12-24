// Where a driven session's view reads and steers its session (#319, ADR 0065): a SessionSource. The view knows no other way to the session,
// so the same view shows a session on the hub, in a browser and in the app, and one of this machine's stations over its local door (#320).
// The hub's source is one call to /api/v1 per action, and /api/live/session for what comes live, through the one hub client (ADR 0073).
import { createContext, useContext } from "react";
import { call, follow } from "@/client/hub";
import type { StreamState } from "@/client/hub";
import type { AnswerSessionBody } from "@/client/hub-types";
import type { DrivenView, HistoryPage, OpenRequest, Selection } from "@/client/types";
import { done, type Done } from "../../run-as";

/** What the live part sends as the session's state: the session and the requests it waits on. */
export type State = { session: DrivenView; requests: OpenRequest[] };
/** A relayed ACP message, as the station sent it. */
export type Relayed = { method?: string; params?: unknown; result?: unknown };
/** An answer to a request the session waits on: a permission option, or a question's values (or "decline"). */
export type Answering = { request: string; option?: string; values?: Record<string, unknown> };

/**
 * What the live part tells: the state, each relayed message with its seq, each answer to a request the session waited on with who gave it
 * (null when the hub doesn't know), and `reload` when the history must be read again.
 */
export type SessionEvents = {
  state: (s: State) => void;
  message: (seq: number, message: Relayed) => void;
  answered: (request: string, by: string | null) => void;
  reload: () => void;
};

/** One session: its history, the actions on it, and what comes live. */
export type SessionSource = {
  /** A page of the history before `before` (null: the newest), and the seq the live part goes on after. */
  history: (before: string | null) => Promise<Done<{ page: HistoryPage; seq: number }>>;
  prompt: (text: string) => Promise<Done<unknown>>;
  /** Cancels the session's turn. */
  cancel: () => Promise<Done<unknown>>;
  answer: (a: Answering) => Promise<Done<unknown>>;
  /** Switches its permission mode. */
  mode: (mode: string) => Promise<Done<unknown>>;
  /** Restarts it on its station, so it reads its plugins, skills and MCP servers again (#245), with other connectors and plugins if given (#338). */
  reload: (selection?: Selection) => Promise<Done<unknown>>;
  /** Stops it; its conversation stays on its station. */
  stop: () => Promise<Done<unknown>>;
  /** Switches its Remote Control (claude.ai) on or off without a restart (#293); null where the source can't (this machine's door). */
  remoteControl: ((on: boolean) => Promise<Done<{ remoteControl: boolean }>>) | null;
  /** Where another session of the same station is shown: the one it went on as after /clear (#267). */
  href: (sessionId: string) => string;
  /** Follows what comes live after `after` (null: from now), telling `live` how the connection goes, until the returned function is called. */
  follow: (after: number | null, on: SessionEvents, live: (s: StreamState) => void) => () => void;
};

/** A session on the hub, by its station and its id (names or ids). */
export function hubSession({ station, session }: { station: string; session: string }): SessionSource {
  const params = { session };
  return {
    history: before => done(call("readSession", { params, query: { station, ...(before ? { before } : {}) } }), r => ({ page: r.page, seq: r.seq })),
    prompt: text => done(call("promptSession", { params, body: { station, text } })),
    cancel: () => done(call("cancelSession", { params, body: { station } })),
    answer: ({ values, ...rest }) =>
      // The hub checks the values against the question's fields (FIELDS.formValues).
      done(call("answerSession", { params, body: { station, ...rest, ...(values && { values: values as AnswerSessionBody["values"] }) } })),
    mode: mode => done(call("setSessionMode", { params, body: { station, mode } })),
    reload: selection => done(call("reloadSession", { params, body: { station, ...(selection && { selection }) } })),
    stop: () => done(call("stopSession", { params, body: { station } })),
    remoteControl: on => done(call("setSessionRemoteControl", { params, body: { station, remoteControl: on } })),
    href: id => `/sessions/${encodeURIComponent(station)}/${encodeURIComponent(id)}`,
    follow: (after, on, live) =>
      follow(
        "/api/live/session",
        {
          session: s => on.state(s as State),
          acp: a => on.message(a.seq, a.message as Relayed),
          answered: a => on.answered(String(a.requestId), a.answeredBy),
          reload: () => on.reload(),
        },
        { station, session, ...(after !== null ? { after: String(after) } : {}) },
        live,
      ),
  };
}

/** The source of the session page that is open; its parts take it from here. */
export const SESSION_SOURCE = createContext<SessionSource | null>(null);

/** The open session's source. */
export function useSessionSource(): SessionSource {
  const source = useContext(SESSION_SOURCE);
  if (!source) {
    throw new Error("useSessionSource outside a session page");
  }
  return source;
}
