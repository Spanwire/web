// The session page's live part (#316, #319): what the page's SessionSource sends after the first page of the history.
import { useEffect, useRef, useState } from "react";
import type { StreamState } from "@/client/hub";
import type { SessionSource, State } from "./session-source";
import { stepOf, type Step } from "./timeline";

export type { State };
/** How the page's live part is: connecting, live or lost. */
export type Live = StreamState;

/** Where the live part starts: once the first page is in, after its seq, for its generation; `onReload` reads the first page again. */
type LiveFrom = { ready: boolean; after: number | null; generation: number; onReload: () => void };

/** The step a relayed message is, when it is a session/update; none otherwise. */
export function stepsOfMessage(message: { method?: string; params?: unknown }, sessionId: string): Step[] {
  const step = stepOf(message, sessionId);
  return step ? [step] : [];
}

/** What following a session gives: its state, the steps of what it relays, and `reload` when the history must be read again. */
type Following = { state: (s: State) => void; steps: (more: Step[]) => void; reload: () => void };

/**
 * Follows `source` after `after`: each relayed message once, in seq order. A message at or before the last seq taken is one this page has
 * already (a reconnect that went on from too early), so nothing is doubled; the source goes on from the last seq it sent, so nothing is lost.
 */
export function followSession(source: SessionSource, sessionId: string, after: number | null, on: Following, live: (s: Live) => void): () => void {
  let last = after ?? -1;
  return source.follow(
    after,
    {
      state: on.state,
      message: (seq, message) => {
        if (seq <= last) {
          return;
        }
        last = seq;
        on.steps(stepsOfMessage(message, sessionId));
      },
      reload: on.reload,
    },
    live,
  );
}

/**
 * The live part once the first page is in: the session's state, and every relayed update as a step, kept per generation of the first page.
 * A `reload` (the relay skipped messages it could not get back) reads the first page again, and the live part starts over after it.
 */
export function useLive(source: SessionSource, sessionId: string, { ready, after, generation, onReload }: LiveFrom, setState: (s: State) => void) {
  const [live, setLive] = useState<Live>("connecting");
  const [stream, setStream] = useState<{ generation: number; steps: Step[] }>({ generation: 0, steps: [] });
  const reload = useRef(onReload);
  useEffect(() => {
    reload.current = onReload;
  }, [onReload]);
  useEffect(() => {
    if (!ready) {
      return undefined;
    }
    const steps = (more: Step[]) => setStream(s => (s.generation === generation ? { generation, steps: [...s.steps, ...more] } : { generation, steps: more }));
    return followSession(source, sessionId, after, { state: setState, steps, reload: () => reload.current() }, setLive);
  }, [ready, after, generation, source, sessionId, setState]);
  return { live, steps: stream.generation === generation ? stream.steps : [] };
}
