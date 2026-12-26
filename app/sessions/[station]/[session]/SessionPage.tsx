// A driven session's page (#222, #319, Spanwire/web #15, #16): the page is an ACP client of its session (session-connection.ts) over its
// SessionSource, and assistant-ui draws the conversation (useExternalStoreRuntime). Around it: what keeps it from being live, what it waits
// on, its panels and the composer. After a reconnect the page reads the history anew: no update lost or doubled (Review Focus 3).
import { AssistantRuntimeProvider, ComposerPrimitive, type AssistantRuntime } from "@assistant-ui/react";
import Link from "@/components/Link";
import { useRouter } from "@/client/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { CodingAgent, DrivenView } from "@/client/types";
import { fill } from "@/components/fill";
import { Button } from "@/components/ui/button";
import { resume } from "../../actions";
import { useToast } from "@/components/shell/Toasts";
import { Composer } from "./Composer";
import type { SessionCopy } from "./copy";
import { NeedsYou } from "./NeedsYou";
import { ContextRing, SessionMenu, SessionSettings, type AgentWorkspaces, type StopWords } from "./SessionControls";
import type { ReloadChoice } from "./ReloadDialog";
import { PageHeader } from "@/components/shell/PageHeader";
import { SessionPanels } from "./SessionPanels";
import { SessionThread } from "./SessionThread";
import { nameOf, stoppedText } from "./name";
import { taskLineOf } from "../../session-text";
import type { State } from "./session-connection";
import { hubSession, SESSION_SOURCE, useSessionSource, type SessionSource } from "./session-source";
import type { Timeline } from "./timeline";
import { useSessionThread, type Live } from "./use-session-thread";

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

/** Where the conversation comes from: the station that keeps it, and whether it comes in live. */
function sourceOf(s: DrivenView, live: Live, t: SessionCopy) {
  const liveness = live === "live" ? t.live : t.connecting;
  const how = s.stationOnline ? liveness : t.sourceOffline;
  return fill(t.source, { station: s.station, how });
}

type HeaderProps = {
  title: string;
  session: DrivenView;
  timeline: Timeline;
  live: Live;
  stopWords: StopWords;
  workspaces: AgentWorkspaces;
  reload: ReloadChoice;
  codingAgent: CodingAgent | null;
  t: SessionCopy;
};

/** The header, as the Claude app's: back to the side bar (on a phone), the title, the context used as a ring, and the ⋯ menu. */
function SessionHeader({ title, session: s, timeline, live, stopWords, workspaces, reload, codingAgent, t }: HeaderProps) {
  const usage = timeline.usage ?? s.usage;
  const actions = (
    <>
      {usage && usage.size > 0 && <ContextRing used={usage.used} size={usage.size} t={t} />}
      {s.status !== "stopped" && (
        <span className="sr-only" aria-live="polite">
          {live === "live" ? t.live : t.connecting}
        </span>
      )}
      <SessionMenu session={s} words={stopWords} source={sourceOf(s, live, t)} workspaces={workspaces} reload={reload} codingAgent={codingAgent} t={t} />
    </>
  );
  return <PageHeader title={title} back actions={actions} />;
}

/** The words of an archived session's banner (#337). */
export type ArchivedWords = { banner: string; resume: string; resumed: string };

/** An archived session's banner (#337): its conversation is read only here, and Resume starts it again, which brings it back. */
export function ArchivedBanner({ session: s, words }: { session: DrivenView; words: ArchivedWords }) {
  const say = useToast();
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    const r = await resume({ stationId: s.stationId, sessionId: s.sessionId });
    setBusy(false);
    say(r.ok, r.ok ? words.resumed : r.error);
  }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-muted px-3 py-2 text-sm" data-testid="archived">
      <span className="min-w-0 flex-1">{words.banner}</span>
      <Button type="button" size="sm" disabled={busy || !s.stationOnline} onClick={run}>
        {words.resume}
      </Button>
    </div>
  );
}

/** What a screen reader hears of what the conversation shows by itself, so it needs no toast (#56): the same words again are said again. */
function useHeard() {
  const [heard, setHeard] = useState({ n: 0, text: "" });
  const hear = useCallback((text: string) => setHeard(h => ({ n: h.n + 1, text })), []);
  const region = (
    <output className="sr-only" data-testid="heard">
      <span key={heard.n}>{heard.text}</span>
    </output>
  );
  return { hear, region };
}

type PageProps = {
  /** Set for an archived session (#337): its words; the conversation shows read only until it runs again. */
  archived?: ArchivedWords;
  initial: State;
  title: string;
  intro: string;
  /** The task Spanwire started the session for (Spanwire #477): a line next to the intro linking to the task; absent for other sessions. */
  task?: { path: string; poster: { name: string; person: string } | null } | null;
  /** The agent that started the session for its person (Spanwire #289), named after the intro; absent for other sessions. */
  startedBy?: { name: string } | null;
  t: SessionCopy;
  maxText: number;
  stopWords: StopWords;
  workspaces: AgentWorkspaces;
  /** What Reload can choose from (#338); without it, or without an offer, Reload reloads at once. */
  reload?: ReloadChoice;
  /** Where the session is read and steered; the hub's by default, a local door's for this machine's stations (#320). */
  local?: SessionSource;
  /** The agent running it as its station offers it (#443): no Remote Control in the menu where it takes none. */
  codingAgent?: CodingAgent | null;
};

/** Over the conversation: the title the agent gave it, when it isn't the session's name, and what keeps it from being live. */
function Above({ session: s, timeline, live, t }: { session: DrivenView; timeline: Timeline; live: Live; t: SessionCopy }) {
  return (
    <>
      {timeline.title && timeline.title !== nameOf(s) && <p className="text-sm text-muted-foreground">{fill(t.agentTitle, { title: timeline.title })}</p>}
      <Notices session={s} live={live} t={t} />
    </>
  );
}

/** The line about the task the session was started for (Spanwire #477), after the intro: who posted it, linking to the task. */
function TaskLine({ task, t }: { task: NonNullable<PageProps["task"]>; t: SessionCopy }) {
  const line = taskLineOf(task, t);
  return (
    <>
      {" · "}
      <Link href={line.href} className="underline">
        {line.text}
      </Link>
    </>
  );
}

/** What the header says under the title: the station and the agent, who started the session, and the task it was started for. */
export function Intro({ intro, startedBy, task, t }: Pick<PageProps, "intro" | "startedBy" | "task" | "t">) {
  return (
    <p className="text-[12px] text-muted-foreground max-nav:hidden">
      {intro}
      {startedBy && ` · ${fill(t.startedByAgent, { name: startedBy.name })}`}
      {task && <TaskLine task={task} t={t} />}
    </p>
  );
}

type AroundProps = { source: SessionSource; runtime: AssistantRuntime; readOnly: boolean; children: ReactNode };

/** What the page's parts share: where the session is steered, and assistant-ui's runtime. An image can be dropped anywhere on it; the composer shows that it takes it. */
function Around({ source, runtime, readOnly, children }: AroundProps) {
  return (
    <SESSION_SOURCE value={source}>
      <AssistantRuntimeProvider runtime={runtime}>
        <ComposerPrimitive.AttachmentDropzone className="group/drop h-full" disabled={readOnly}>
          {children}
        </ComposerPrimitive.AttachmentDropzone>
      </AssistantRuntimeProvider>
    </SESSION_SOURCE>
  );
}

/** The page's client part: its header, and under it the conversation with what waits on the person and the composer. */
export function SessionPage({
  initial,
  title,
  intro,
  task = null,
  startedBy = null,
  t,
  maxText,
  stopWords,
  workspaces,
  reload = null,
  local,
  archived,
  codingAgent = null,
}: PageProps) {
  const say = useToast();
  const { hear, region } = useHeard();
  const at = initial.session;
  const hub = useMemo(() => hubSession({ station: at.stationId, session: at.sessionId }), [at.stationId, at.sessionId]);
  const source = local ?? hub;
  const c = useSessionThread({
    source,
    sessionId: at.sessionId,
    initial,
    say,
    hear,
    failed: t.failed,
    answeredText: t.answered,
    sent: t.sent,
    cancelled: t.cancelled,
    modeChanged: t.modeChanged,
    refusedText: t.refused,
    unconfirmedText: t.unconfirmed,
    offlineText: t.offline,
    hubRefusedText: t.hubRefused,
    hubRefusedPlainText: t.hubRefusedPlain,
  });
  const s = c.state.session;
  useFollow(source, s, initial.session.continuedAs);
  const mode = c.timeline.mode ?? s.mode ?? "default";
  // Archived until it runs again: a resume ends the archive in the hub, and the page goes on as for any session.
  const readOnly = archived && s.status === "stopped" ? archived : undefined;
  const header = <SessionHeader {...{ title, stopWords, workspaces, reload, codingAgent, t }} session={s} timeline={c.timeline} live={c.live} />;
  return (
    <Around source={source} runtime={c.runtime} readOnly={readOnly !== undefined}>
      <SessionThread
        loaded={c.loaded}
        header={header}
        intro={<Intro intro={intro} startedBy={startedBy} task={task} t={t} />}
        above={<Above session={s} timeline={c.timeline} live={c.live} t={t} />}
        panels={<SessionPanels session={s} timeline={c.timeline} t={t} />}
        live={c.live}
        t={t}
      >
        {region}
        <NeedsYou asking={c.asking} questions={c.state.requests} taken={c.taken} onAnswered={() => hear(t.answered)} t={t} />
        {readOnly ? (
          <ArchivedBanner session={s} words={readOnly} />
        ) : (
          <Composer
            session={s}
            maxText={maxText}
            settings={<SessionSettings session={s} current={mode} entry={codingAgent} onMode={c.setMode} t={t} />}
            onSend={c.send}
            onStop={c.cancel}
            t={t}
          />
        )}
      </SessionThread>
    </Around>
  );
}
