// The session page's conversation (Spanwire/web #15, #16): the page as an ACP client of its session (acp-connection.ts), drawn by
// assistant-ui over useExternalStoreRuntime. The history pages and what comes live are folded into rows (timeline.ts) and turned into
// assistant-ui's messages (session-thread.ts); sending is a prompt, stopping cancels the turn, scrolling up reads the page before. Permission
// prompts come as ACP requests and wait here until the person answers one, or the session no longer waits on it.
import type { RequestPermissionRequest, RequestPermissionResponse, SessionNotification } from "@agentclientprotocol/sdk";
import { useExternalStoreRuntime, type AppendMessage, type ThreadMessageLike } from "@assistant-ui/react";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { StreamState } from "@/client/hub";
import type { DrivenView } from "@/client/types";
import { fill } from "@/components/fill";
import type { Done } from "../../run-as";
import { IMAGE_ATTACHMENTS, imagesOf } from "./image-attachments";
import { promptOf, type PromptBlock } from "./prompt";
import { promptUpdates, type HistoryLoad, type SessionConnection, type State } from "./session-connection";
import type { SessionSource } from "./session-source";
import { stepOfNotification, threadOf } from "./session-thread";
import { fold, type Step, type Timeline } from "./timeline";

/** A permission prompt the session waits on, and the option the person picked while it is being sent (null: not answered yet). */
export type Asking = { request: RequestPermissionRequest; answer: (optionId: string) => void; sending: string | null };

/** Whether the session is in a turn, so a prompt queues into it and the turn can be cancelled. */
export const isWorking = (s: DrivenView) => s.stationOnline && (s.status === "busy" || s.status === "working" || s.status === "waiting");

/** What the person sent from the composer, as a prompt. */
export function promptOfAppend(m: AppendMessage): PromptBlock[] {
  const text = m.content.map(p => (p.type === "text" ? p.text : "")).join("");
  return promptOf(text.trim(), imagesOf(m.attachments ?? []).urls);
}

type SetAsking = (f: (a: Asking[]) => Asking[]) => void;

/** The prompts without `request`. */
const without = (request: RequestPermissionRequest) => (a: Asking[]) => a.filter(x => x.request !== request);

/** The prompts with `optionId` being sent for `request`, unless an option is being sent for it already. */
const sending = (request: RequestPermissionRequest, optionId: string) => (a: Asking[]) =>
  a.map(x => (x.request === request && !x.sending ? { ...x, sending: optionId } : x));

/**
 * Waits for the person's answer to one request: it resolves when they pick an option, which stays listed as being sent until `signal`
 * aborts, once the session took or refused it; a request withdrawn before an answer ends as cancelled.
 */
export function waitForAnswer(request: RequestPermissionRequest, signal: AbortSignal, setAsking: SetAsking) {
  return new Promise<RequestPermissionResponse>(resolve => {
    signal.addEventListener("abort", () => {
      setAsking(without(request));
      resolve({ outcome: { outcome: "cancelled" } });
    });
    const answer = (optionId: string) => {
      setAsking(sending(request, optionId));
      resolve({ outcome: { outcome: "selected", optionId } });
    };
    setAsking(a => [...a, { request, answer, sending: null }]);
  });
}

/** The permission prompts waiting on the person: each ACP request kept until it is answered or its signal aborts. */
function useAsking() {
  const [asking, setAsking] = useState<Asking[]>([]);
  const ask = useCallback((request: RequestPermissionRequest, signal: AbortSignal) => waitForAnswer(request, signal, setAsking), []);
  return { asking, ask };
}

/** A request the session waited on that someone answered, here or on another client: what it asked, and who answered it. */
export type Taken = { id: string; kind: string; title: string; by: string | null };

/** The answered requests with one more, from the requests the session waited on; one it didn't list, or one already there, changes nothing. */
export function withTaken(taken: Taken[], requests: State["requests"], id: string, by: string | null): Taken[] {
  const q = requests.find(r => String(r.id) === id);
  return q && !taken.some(x => x.id === id) ? [...taken, { id, kind: q.kind, title: q.title, by }] : taken;
}

type Options = {
  source: SessionSource;
  sessionId: string;
  initial: State;
  say: (ok: boolean, text: string) => void;
  /** Tells a screen reader what the conversation itself shows, without a toast. */
  hear: (text: string) => void;
  /** What is said: a toast when an action failed, and to a screen reader that a permission prompt was answered. */
  failed: string;
  answeredText: string;
  /** The lines under a prompt: the agent refused it, or it may not have arrived. */
  refusedText: string;
  unconfirmedText: string;
  /** The connection's own errors: none to send over, and the hub refusing one. */
  offlineText: string;
  hubRefusedText: string;
  hubRefusedPlainText: string;
};

/** The history read so far and what came live after it, and the number the next step heard live takes. */
export type Read = { older: Step[]; live: Step[]; before: string | null; loaded: boolean; next: number };

/** The newest page as the read: its steps numbered from 0, what comes live after them. */
export const newest = (page: { steps: Step[]; before: string | null }): Read => ({
  older: page.steps.map((x, n) => ({ ...x, n })),
  live: [],
  before: page.before,
  loaded: true,
  next: page.steps.length,
});

/**
 * The read with the page before `cursor` put in front of it, its steps numbered back from the first one read. A page read before the
 * history was read again (a reset), or one already put in front, no longer comes before what is read, so the read stays as it is.
 */
export function prepended(x: Read, cursor: string | null, page: { steps: Step[]; before: string | null }): Read {
  if (x.before !== cursor) {
    return x;
  }
  const first = (x.older[0]?.n ?? 0) - page.steps.length;
  return { ...x, older: [...page.steps.map((s, i) => ({ ...s, n: first + i })), ...x.older], before: page.before };
}

/** The read with a step heard live after it. */
export const heardLive = (x: Read, step: Step): Read => ({ ...x, live: [...x.live, { ...step, n: x.next }], next: x.next + 1 });

/** How the live part goes: connecting, live or lost. */
export type Live = StreamState;

/** A line of the page's own under the conversation, as ACP's notice. */
const noticeStep = (title: string, description = ""): Step => ({ update: { sessionUpdate: "notice", title, description } });

/** The steps of a newest page, with the prompts that may not have arrived shown again at its end, said so. */
export const pageSteps = (r: HistoryLoad, sessionId: string, unconfirmed: string) => [
  ...r.updates.map(n => stepOfNotification(n, sessionId)),
  ...r.unconfirmed.flatMap(prompt => [...promptUpdates(prompt).map(u => ({ update: u as Step["update"] })), noticeStep(unconfirmed)]),
];

/** The history pages over the connection: the newest (again, after a reset), and the one before what is read. */
function useHistory(conn: RefObject<SessionConnection | null>, { say, failed, sessionId, refusedText, unconfirmedText }: Options) {
  const [read, setRead] = useState<Read>({ older: [], live: [], before: null, loaded: false, next: 0 });
  const steps = useCallback((r: HistoryLoad) => pageSteps(r, sessionId, unconfirmedText), [sessionId, unconfirmedText]);
  const loadNewest = useCallback(async () => {
    const r = await conn.current?.agent.load(null);
    if (r?.ok === false) {
      say(false, `${failed} ${r.error}`);
    }
    setRead(x => (r?.ok ? newest({ steps: steps(r.value), before: r.value.before }) : { ...x, loaded: true }));
  }, [conn, say, failed, steps]);
  const loadEarlier = useCallback(async () => {
    const cursor = read.before;
    // Reading the newest page again (null) would start following anew: there is nothing before the start.
    if (cursor === null) {
      return;
    }
    const r = await conn.current?.agent.load(cursor);
    if (r?.ok === false) {
      say(false, `${failed} ${r.error}`);
    }
    if (r?.ok) {
      setRead(x => prepended(x, cursor, { steps: steps(r.value), before: r.value.before }));
    }
  }, [conn, read.before, say, failed, steps]);
  const heard = useCallback((n: SessionNotification) => setRead(x => heardLive(x, stepOfNotification(n, sessionId))), [sessionId]);
  const refused = useCallback((error: string) => setRead(x => heardLive(x, noticeStep(refusedText, error))), [refusedText]);
  return { read, loadNewest, loadEarlier, heard, refused };
}

/**
 * The session's state, and the requests in it that someone answered: the hub drops an answered request from the state and only says who
 * answered it, so each is kept here, with what it asked, until the person sends their next prompt.
 */
function useStateAndTaken(initial: State) {
  const [state, setState] = useState<State>(initial);
  const [taken, setTaken] = useState<Taken[]>([]);
  const requests = useRef(initial.requests);
  const onState = useCallback((s: State) => {
    requests.current = s.requests;
    setState(s);
  }, []);
  const onTaken = useCallback((id: string, by: string | null) => {
    // Read now: the state without the request may come before React runs the update.
    const listed = requests.current;
    setTaken(t => withTaken(t, listed, id, by));
  }, []);
  const clearTaken = useCallback(() => setTaken([]), []);
  return { state, onState, taken, onTaken, clearTaken };
}

/** The page's connection to its session, and what it read and heard. */
function useConnection(o: Options) {
  const { state, onState, taken, onTaken, clearTaken } = useStateAndTaken(o.initial);
  const [live, setLive] = useState<Live>("connecting");
  const { asking, ask } = useAsking();
  const conn = useRef<SessionConnection | null>(null);
  const h = useHistory(conn, o);
  const { source, say, hear, failed, answeredText, offlineText, hubRefusedText, hubRefusedPlainText } = o;
  const { loadNewest, heard, refused } = h;
  useEffect(() => {
    // loadNewest says itself when the read fails; nothing is left to catch.
    const readAgain = () => {
      loadNewest().catch(() => undefined);
    };
    const client = {
      sessionUpdate: heard,
      requestPermission: ask,
      state: onState,
      live: setLive,
      reset: readAgain,
      answered: (r: Done<unknown>) => (r.ok ? hear(answeredText) : say(false, `${failed} ${r.error}`)),
      taken: onTaken,
      refused,
      words: { offline: offlineText, hubRefused: (status?: number) => (status ? fill(hubRefusedText, { status: String(status) }) : hubRefusedPlainText) },
    };
    const c = source.connect(client);
    conn.current = c;
    readAgain();
    return () => {
      c.close();
      conn.current = null;
    };
  }, [source, ask, heard, refused, loadNewest, say, hear, failed, answeredText, offlineText, hubRefusedText, hubRefusedPlainText, onState, onTaken]);
  const agent = useCallback(() => conn.current?.agent, []);
  return { state, live, read: h.read, asking, taken, clearTaken, loadEarlier: h.loadEarlier, agent };
}

/** Runs an action on the session and says how it went: a failure as a toast, that it is done with `tell` (a toast too, unless given). */
function useRun(say: Options["say"], failed: string) {
  return useCallback(
    async (action: (() => Promise<Done<unknown>>) | undefined, done: string, tell = (text: string) => say(true, text)) => {
      const r = await action?.();
      if (r && !r.ok) {
        say(false, `${failed} ${r.error}`);
        return false;
      }
      tell(done);
      return true;
    },
    [say, failed],
  );
}

/** What the page draws: assistant-ui's runtime over the conversation, and around it the state, the folded timeline and what waits on the person. */
export function useSessionThread(o: Options & { sent: string; cancelled: string; modeChanged: string }) {
  const c = useConnection(o);
  const run = useRun(o.say, o.failed);
  const agent = c.agent;
  const timeline: Timeline = useMemo(() => fold([...c.read.older, ...c.read.live]), [c.read.older, c.read.live]);
  const s = c.state.session;
  const working = isWorking(s);
  const messages = useMemo(() => threadOf(timeline.items, working), [timeline.items, working]);
  // assistant-ui isn't told the session runs: it would hold back a prompt sent meanwhile, and the station queues it into the turn. The last
  // message shows as running (threadOf), and the composer's stop button cancels the turn itself.
  const runtime = useExternalStoreRuntime<ThreadMessageLike>({
    messages,
    convertMessage: m => m,
    isDisabled: !s.stationOnline,
    isLoading: !c.read.loaded,
    hasEarlier: c.read.before !== null,
    onLoadEarlier: c.loadEarlier,
    // Only where the session's agent takes images: without an adapter nothing can be pasted, dropped or picked.
    adapters: s.promptCapabilities.image ? { attachments: IMAGE_ATTACHMENTS } : undefined,
    onNew: async m => {
      await run(agent() && (() => agent()!.prompt(promptOfAppend(m))), o.sent, o.hear);
    },
  });
  const { clearTaken } = c;
  const { sent: sentText, hear } = o;
  const send = useCallback(
    async (prompt: PromptBlock[]) => {
      const sent = await run(agent() && (() => agent()!.prompt(prompt)), sentText, hear);
      if (sent) {
        clearTaken();
      }
      return sent;
    },
    [run, agent, sentText, hear, clearTaken],
  );
  const cancel = useCallback(async () => {
    await run(agent() && (() => agent()!.cancel()), o.cancelled);
  }, [run, agent, o.cancelled]);
  const setMode = useCallback((mode: string) => run(agent() && (() => agent()!.setMode(mode)), fill(o.modeChanged, { mode })), [run, agent, o.modeChanged]);
  return { runtime, send, cancel, setMode, state: c.state, live: c.live, timeline, asking: c.asking, taken: c.taken, loaded: c.read.loaded };
}
