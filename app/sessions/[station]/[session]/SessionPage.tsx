// A driven session's page (#222, #319), over its SessionSource: the timeline folded from its history pages and the live ACP stream, what
// it waits on, its panels and the composer. The first history page says up to which relayed seq it goes; the live stream opens after that seq (the relay holds the
// recent messages), and a reconnect goes on from the last seq it got (Last-Event-ID): no update lost or doubled (Review Focus 3).
import Link from "@/components/Link";
import { useRouter } from "@/client/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DrivenView, HistoryPage } from "@/client/types";
import { fill } from "@/components/fill";
import { useToast } from "@/components/shell/Toasts";
import { Composer } from "./Composer";
import type { SessionCopy } from "./copy";
import { NeedsYou } from "./NeedsYou";
import { ContextRing, SessionMenu, SessionSettings, type AgentWorkspaces, type StopWords } from "./SessionControls";
import { PageHeader } from "@/components/shell/PageHeader";
import { SessionPanels } from "./SessionPanels";
import { SessionTimeline } from "./SessionTimeline";
import { nameOf, stoppedText } from "./name";
import { useLive, type Live, type State } from "./live-session";
import { hubSession, SESSION_SOURCE, useSessionSource, type SessionSource } from "./session-source";
import { fold, type Step, type Timeline, type Update } from "./timeline";

const stepsOf = (page: HistoryPage): Step[] => page.entries.map(e => ({ update: e.update as Update }));

/** The history pages read so far, oldest first, and the cursor of the page before them. */
function useHistory(source: SessionSource, say: (ok: boolean, text: string) => void, t: SessionCopy) {
  const [older, setOlder] = useState<Step[]>([]);
  const [before, setBefore] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  /** The seq the first page goes to: the live stream opens after it, so nothing relayed meanwhile is lost or doubled. */
  const [seq, setSeq] = useState<number | null>(null);
  /** Counts the first pages read: a reload reads it again, and the live stream starts over after its seq. */
  const [generation, setGeneration] = useState(0);
  const [busy, setBusy] = useState(false);
  const load = useCallback(
    async (cursor: string | null) => {
      setBusy(true);
      const r = await source.history(cursor);
      setBusy(false);
      setLoaded(true);
      if (!r.ok) {
        say(false, `${t.failed} ${r.error}`);
        return;
      }
      setBefore(r.value.page.before);
      if (cursor !== null) {
        setOlder(o => [...stepsOf(r.value.page), ...o]);
        return;
      }
      setOlder(stepsOf(r.value.page));
      setSeq(r.value.seq);
      setGeneration(g => g + 1);
    },
    [source, say, t],
  );
  return { older, before, loaded, busy, load, seq, generation };
}

/** What keeps the page from being live: the station offline (a banner: nothing new comes or goes until it is back), the stream lost, the session stopped. */
function Notices({ session: s, live, t }: { session: DrivenView; live: Live; t: SessionCopy }) {
  const source = useSessionSource();
  return (
    <>
      {!s.stationOnline && (
        <output className="block rounded-md border border-warning bg-warning-soft px-3 py-2 text-sm">{fill(t.stationOffline, { station: s.station })}</output>
      )}
      {live === "lost" && <p className="text-sm text-muted-foreground">{t.lost}</p>}
      {s.status === "stopped" && !s.continuedAs && <p className="text-sm text-muted-foreground">{stoppedText(s, t)}</p>}
      {s.continuedAs && (
        <p className="text-sm text-muted-foreground" data-testid="continued">
          {t.continued}{" "}
          <Link href={source.href(s.continuedAs)} className="underline">
            {t.openContinued}
          </Link>
        </p>
      )}
    </>
  );
}

/**
 * Follows the conversation after /clear (#267): when the session open here goes on as a new one while the page is open, the page moves to
 * that one. A cleared session opened later stays, to be read, with a link to where it went on.
 */
function useFollow(source: SessionSource, s: DrivenView, opened: string | null) {
  const router = useRouter();
  useEffect(() => {
    if (s.continuedAs && s.continuedAs !== opened) {
      router.replace(source.href(s.continuedAs));
    }
  }, [source, s.continuedAs, opened, router]);
}

/** Loads the newest history once, when the page opens. */
function useFirstLoad(load: (before: null) => void) {
  const started = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      load(null);
    }
  }, [load]);
}

/** Where the conversation comes from: the station that keeps it, and whether it comes in live. */
function sourceOf(s: DrivenView, live: Live, t: SessionCopy) {
  const liveness = live === "live" ? t.live : t.connecting;
  const how = s.stationOnline ? liveness : t.sourceOffline;
  return fill(t.source, { station: s.station, how });
}

type HeaderProps = { title: string; session: DrivenView; timeline: Timeline; live: Live; stopWords: StopWords; workspaces: AgentWorkspaces; t: SessionCopy };

/** The header, as the Claude app's: back to the side bar (on a phone), the title, the context used as a ring, and the ⋯ menu. */
function SessionHeader({ title, session: s, timeline, live, stopWords, workspaces, t }: HeaderProps) {
  const usage = timeline.usage ?? s.usage;
  const actions = (
    <>
      {usage && usage.size > 0 && <ContextRing used={usage.used} size={usage.size} t={t} />}
      {s.status !== "stopped" && (
        <span className="sr-only" aria-live="polite">
          {live === "live" ? t.live : t.connecting}
        </span>
      )}
      <SessionMenu session={s} words={stopWords} source={sourceOf(s, live, t)} workspaces={workspaces} t={t} />
    </>
  );
  return <PageHeader title={title} back actions={actions} />;
}

type PageProps = {
  initial: State;
  title: string;
  intro: string;
  t: SessionCopy;
  maxText: number;
  stopWords: StopWords;
  workspaces: AgentWorkspaces;
  /** Where the session is read and steered; the hub's by default, a local door's for this machine's stations (#320). */
  local?: SessionSource;
};

/** The page's client part: its header, and under it the conversation with what waits on the person and the composer. */
export function SessionPage({ initial, title, intro, t, maxText, stopWords, workspaces, local }: PageProps) {
  const say = useToast();
  const [state, setState] = useState<State>(initial);
  const s = state.session;
  const hub = useMemo(() => hubSession({ station: s.stationId, session: s.sessionId }), [s.stationId, s.sessionId]);
  const source = local ?? hub;
  const h = useHistory(source, say, t);
  const { load } = h;
  const onReload = useCallback(() => load(null), [load]);
  const { live, steps } = useLive(source, s.sessionId, { ready: h.loaded, after: h.seq, generation: h.generation, onReload }, setState);
  useFirstLoad(load);
  useFollow(source, s, initial.session.continuedAs);
  const timeline = useMemo(() => fold([...h.older, ...steps]), [h.older, steps]);
  return (
    <SESSION_SOURCE value={source}>
      <SessionHeader title={title} session={s} timeline={timeline} live={live} stopWords={stopWords} workspaces={workspaces} t={t} />
      <div className="mx-auto grid max-w-[1100px] gap-4 px-5 py-4 max-nav:px-3">
        <p className="text-[12px] text-muted-foreground max-nav:hidden">{intro}</p>
        <SessionBody state={state} timeline={timeline} history={h} live={live} maxText={maxText} t={t} />
      </div>
    </SESSION_SOURCE>
  );
}

type BodyProps = { state: State; timeline: Timeline; history: ReturnType<typeof useHistory>; live: Live; maxText: number; t: SessionCopy };

/** The conversation, what waits on the person and the composer, with the plan and subagents beside them on a wide screen. */
function SessionBody({ state, timeline, history: h, live, maxText, t }: BodyProps) {
  const s = state.session;
  const mode = timeline.mode ?? s.mode ?? "default";
  return (
    <div className="grid gap-4 lg:grid-flow-col lg:grid-cols-[minmax(0,1fr)] lg:auto-cols-[300px]" data-testid="driven-session" data-live={live}>
      <div className="grid min-w-0 content-start gap-4">
        {timeline.title && timeline.title !== nameOf(s) && <p className="text-sm text-muted-foreground">{fill(t.agentTitle, { title: timeline.title })}</p>}
        <Notices session={s} live={live} t={t} />
        <SessionTimeline items={timeline.items} before={h.before} loaded={h.loaded} busy={h.busy} onEarlier={() => h.load(h.before)} t={t}>
          <NeedsYou requests={state.requests} t={t} />
          <Composer session={s} name={nameOf(s)} maxText={maxText} settings={<SessionSettings session={s} current={mode} t={t} />} t={t} />
        </SessionTimeline>
      </div>
      <SessionPanels session={s} timeline={timeline} t={t} />
    </div>
  );
}
