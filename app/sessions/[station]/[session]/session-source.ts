// Where a driven session's view reads and steers its session (#319, ADR 0065): a SessionSource. The view knows no other way to the session,
// so the same view shows a session on the hub, in a browser and in the app, and one of this machine's stations over its local door (#320).
// The conversation goes over its connection (session-connection.ts); control is one call to /api/v1 per action (ADR 0073).
import { createContext, useContext } from "react";
import { call } from "@/client/hub";
import type { AnswerSessionBody } from "@/client/hub-types";
import type { Selection } from "@/client/types";
import { done, type Done } from "../../run-as";
import { connectSession } from "./acp-connection";
import type { SessionClient, SessionConnection } from "./session-connection";

/** An answer to a request the session waits on: a permission option, or a question's values (or "decline"). */
export type Answering = { request: string; option?: string; values?: Record<string, unknown> };

/** One session: its connection, and the control actions on it. */
export type SessionSource = {
  /** Connects the view to the session. */
  connect: (client: SessionClient) => SessionConnection;
  /** Answers a question the session waits on. */
  answer: (a: Answering) => Promise<Done<unknown>>;
  /** Restarts it on its station, so it reads its plugins, skills and MCP servers again (#245), with other connectors and plugins if given (#338). */
  reload: (selection?: Selection) => Promise<Done<unknown>>;
  /** Stops it; its conversation stays on its station. */
  stop: () => Promise<Done<unknown>>;
  /** Switches its Remote Control (claude.ai) on or off without a restart (#293); null where the source can't (this machine's door). */
  remoteControl: ((on: boolean) => Promise<Done<{ remoteControl: boolean }>>) | null;
  /** Where another session of the same station is shown: the one it went on as after /clear (#267). */
  href: (sessionId: string) => string;
};

/** A session on the hub, by its station's id and its own. */
export function hubSession({ station, session }: { station: string; session: string }): SessionSource {
  const params = { session };
  return {
    connect: client => connectSession({ station, session }, client),
    answer: ({ values, ...rest }) =>
      // The hub checks the values against the question's fields (FIELDS.formValues).
      done(call("answerSession", { params, body: { station, ...rest, ...(values && { values: values as AnswerSessionBody["values"] }) } })),
    reload: selection => done(call("reloadSession", { params, body: { station, ...(selection && { selection }) } })),
    stop: () => done(call("stopSession", { params, body: { station } })),
    remoteControl: on => done(call("setSessionRemoteControl", { params, body: { station, remoteControl: on } })),
    href: id => `/sessions/${encodeURIComponent(station)}/${encodeURIComponent(id)}`,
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
