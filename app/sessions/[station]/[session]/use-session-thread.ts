// The session page's conversation (Spanwire/web #15, #16): the page as an ACP client of its session (acp-connection.ts), drawn by
// assistant-ui over useExternalStoreRuntime. The history pages and what comes live are folded into rows (timeline.ts) and turned into
// assistant-ui's messages (session-thread.ts); sending is a prompt, stopping cancels the turn, scrolling up reads the page before. Permission
// prompts come as ACP requests and wait here until the person answers one, or the session no longer waits on it.
import type { RequestPermissionRequest, RequestPermissionResponse, SessionNotification } from "@agentclientprotocol/sdk";
import { useExternalStoreRuntime, type AppendMessage, type ThreadMessageLike } from "@assistant-ui/react";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { StreamState } from "@/client/hub";
import type { DrivenView } from "@/client/types";
import type { Done } from "../../run-as";
import { connectSession, type HistoryLoad, type SessionConnection } from "./acp-connection";
import type { SessionSource, State } from "./session-source";
import { stepOfNotification, threadOf } from "./session-thread";
import { fold, type Step, type Timeline } from "./timeline";

/** A permission prompt the session waits on, until the person picks one of its options. */
export type Asking = { request: RequestPermissionRequest; answer: (optionId: string) => void };

/** Whether the session is in a turn, so a prompt queues into it and the turn can be cancelled. */
export const isWorking = (s: DrivenView) => s.stationOnline && (s.status === "busy" || s.status === "working" || s.status === "waiting");

/** The text of what the person sent from the composer. */
export const textOfAppend = (m: AppendMessage) =>
  m.content
    .map(p => (p.type === "text" ? p.text : ""))
    .join("")
    .trim();

type SetAsking = (f: (a: Asking[]) => Asking[]) => void;

/** Waits for the person's answer to one request: it is listed until they pick an option, or until `signal` withdraws it (outcome cancelled). */
export function waitForAnswer(request: RequestPermissionRequest, signal: AbortSignal, setAsking: SetAsking) {
  return new Promise<RequestPermissionResponse>(resolve => {
    const settle = (r: RequestPermissionResponse) => {
      setAsking(a => a.filter(x => x.request !== request));
      resolve(r);
    };
    signal.addEventListener("abort", () => settle({ outcome: { outcome: "cancelled" } }));
    setAsking(a => [...a, { request, answer: optionId => settle({ outcome: { outcome: "selected", optionId } }) }]);
  });
}

/** The permission prompts waiting on the person: each ACP request kept until it is answered or its signal aborts. */
function useAsking() {
  const [asking, setAsking] = useState<Asking[]>([]);
  const ask = useCallback((request: RequestPermissionRequest, signal: AbortSignal) => waitForAnswer(request, signal, setAsking), []);
  return { asking, ask };
}

type Options = { source: SessionSource; sessionId: string; initial: State; say: (ok: boolean, text: string) => void; failed: string };

/** The history read so far and what came live after it. */
type Read = { older: Step[]; live: Step[]; before: string | null; loaded: boolean };

/** How the live part goes: connecting, live or lost. */
export type Live = StreamState;

/** The history pages over the connection: the newest (again, after a reset), and the one before what is read. */
function useHistory(conn: RefObject<SessionConnection | null>, { say, failed, sessionId }: Options) {
  const [read, setRead] = useState<Read>({ older: [], live: [], before: null, loaded: false });
  const steps = useCallback((r: HistoryLoad) => r.updates.map(n => stepOfNotification(n, sessionId)), [sessionId]);
  const loadNewest = useCallback(async () => {
    const r = await conn.current?.agent.load(null);
    if (r?.ok === false) {
      say(false, `${failed} ${r.error}`);
    }
    setRead(x => (r?.ok ? { older: steps(r.value), live: [], before: r.value.before, loaded: true } : { ...x, loaded: true }));
  }, [conn, say, failed, steps]);
  const loadEarlier = useCallback(async () => {
    const r = await conn.current?.agent.load(read.before);
    if (r?.ok === false) {
      say(false, `${failed} ${r.error}`);
    }
    if (r?.ok) {
      setRead(x => ({ ...x, older: [...steps(r.value), ...x.older], before: r.value.before }));
    }
  }, [conn, read.before, say, failed, steps]);
  const heard = useCallback((n: SessionNotification) => setRead(x => ({ ...x, live: [...x.live, stepOfNotification(n, sessionId)] })), [sessionId]);
  return { read, loadNewest, loadEarlier, heard };
}

/** The page's connection to its session, and what it read and heard. */
function useConnection(o: Options) {
  const [state, setState] = useState<State>(o.initial);
  const [live, setLive] = useState<Live>("connecting");
  const { asking, ask } = useAsking();
  const conn = useRef<SessionConnection | null>(null);
  const h = useHistory(conn, o);
  const { source, sessionId, say, failed } = o;
  const { loadNewest, heard } = h;
  useEffect(() => {
    // loadNewest says itself when the read fails; nothing is left to catch.
    const readAgain = () => {
      loadNewest().catch(() => undefined);
    };
    const client = {
      sessionUpdate: heard,
      requestPermission: ask,
      state: setState,
      live: setLive,
      reset: readAgain,
      failed: (e: string) => say(false, `${failed} ${e}`),
    };
    const c = connectSession(source, sessionId, client);
    conn.current = c;
    readAgain();
    return () => {
      c.close();
      conn.current = null;
    };
  }, [source, sessionId, ask, heard, loadNewest, say, failed]);
  return { state, live, read: h.read, asking, loadEarlier: h.loadEarlier, agent: () => conn.current?.agent };
}

/** Runs an action on the session and says how it went. */
function useRun(say: Options["say"], failed: string) {
  return useCallback(
    async (action: (() => Promise<Done<unknown>>) | undefined, done: string) => {
      const r = await action?.();
      if (r && !r.ok) {
        say(false, `${failed} ${r.error}`);
        return;
      }
      say(true, done);
    },
    [say, failed],
  );
}

/** What the page draws: assistant-ui's runtime over the conversation, and around it the state, the folded timeline and what waits on the person. */
export function useSessionThread(o: Options & { sent: string; cancelled: string }) {
  const c = useConnection(o);
  const run = useRun(o.say, o.failed);
  const timeline: Timeline = useMemo(() => fold([...c.read.older, ...c.read.live]), [c.read.older, c.read.live]);
  const s = c.state.session;
  const working = isWorking(s);
  const messages = useMemo(() => threadOf(timeline.items, working), [timeline.items, working]);
  const runtime = useExternalStoreRuntime<ThreadMessageLike>({
    messages,
    convertMessage: m => m,
    isRunning: working,
    isDisabled: !s.stationOnline,
    isLoading: !c.read.loaded,
    hasEarlier: c.read.before !== null,
    onLoadEarlier: c.loadEarlier,
    onNew: m => run(c.agent() && (() => c.agent()!.prompt(textOfAppend(m))), o.sent),
    onCancel: () => run(c.agent() && (() => c.agent()!.cancel()), o.cancelled),
  });
  return { runtime, state: c.state, live: c.live, timeline, asking: c.asking, loaded: c.read.loaded };
}
