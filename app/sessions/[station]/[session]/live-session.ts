// The session page's live stream (#316): /api/live/session through the hub client, after the first page of the history.
import { useEffect, useRef, useState } from "react";
import { follow, type StreamState } from "@/client/hub";
import type { DrivenView, OpenRequest } from "@/client/types";
import { stepOf, type Step } from "./timeline";

/** What the live stream sends as `session`: the session and the requests it waits on. */
export type State = { session: DrivenView; requests: OpenRequest[] };
/** How the page's stream is: connecting, live or lost. */
export type Live = StreamState;

/** Where the stream starts: once the first page is in, after its seq, for its generation; `onReload` reads the first page again. */
type LiveFrom = { ready: boolean; after: number | null; generation: number; onReload: () => void };

/** The step a relayed message is, when it is a session/update; none otherwise. */
export function stepsOfMessage(message: { method?: string; params?: unknown }, sessionId: string): Step[] {
  const step = stepOf(message, sessionId);
  return step ? [step] : [];
}

/**
 * The live stream once the first page is in: the session's state, and every relayed update as a step, kept per generation of the first
 * page. A `reload` (the relay skipped messages it could not get back) reads the first page again, and the stream starts over after it.
 */
export function useLive(stationId: string, sessionId: string, { ready, after, generation, onReload }: LiveFrom, setState: (s: State) => void) {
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
    const add = (more: Step[]) => setStream(s => (s.generation === generation ? { generation, steps: [...s.steps, ...more] } : { generation, steps: more }));
    const query: Record<string, string> = { station: stationId, session: sessionId };
    if (after !== null) {
      query.after = String(after);
    }
    return follow(
      "/api/live/session",
      { session: s => setState(s as State), acp: a => add(stepsOfMessage(a.message, sessionId)), reload: () => reload.current() },
      query,
      setLive,
    );
  }, [ready, after, generation, stationId, sessionId, setState]);
  return { live, steps: stream.generation === generation ? stream.steps : [] };
}
