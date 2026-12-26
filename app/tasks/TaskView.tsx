import Link from "@/components/Link";
import { useDates } from "next-app-kit-ui";
import { useState, type ReactNode } from "react";
import type { Language } from "@/client/language";
import type { Event, TaskWhole } from "@/client/types";
import { copyFor } from "@/components/copy";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon, NAV_ICONS } from "@/components/icons";
import { Markdown } from "@/components/Markdown";
import { Page } from "@/components/shell/AppShell";
import { AppShell } from "@/components/shell/Shell";
import { useToast } from "@/components/shell/Toasts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogTitle } from "@/components/ui/dialog";
import { Confirm, Dialog } from "../sessions/SessionDialogs";
import type { Done } from "../sessions/run-as";
import { eventText } from "./actions";
import { holderLook, holderSession, posterName, type HolderSession, type TasksCopy } from "./board";
import { HolderState, Waiting } from "./TaskCard";
import { FinishButtons, type Finish } from "./FinishTask";
import { useTask } from "./task";

const CARD = "grid gap-2 rounded-2xl border border-border bg-card p-4";
const H2 = "text-[0.9375rem] font-semibold";
const STATE_LOOK = { open: "neutral", claimed: "success", done: "success", failed: "destructive", cancelled: "neutral" } as const;

/** One fact about the task: its name and its value. */
function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-label text-muted-foreground">{name}</dt>
      <dd className="text-sm break-words">{children}</dd>
    </div>
  );
}

/** The holder's session: its link, and whether it is working, needs the person or stopped without a result. */
function SessionFact({ task, session, t }: { task: TaskWhole; session: HolderSession | null; t: TasksCopy }) {
  if (!session) {
    return <>{t.noSession}</>;
  }
  return (
    <span className="flex flex-wrap items-baseline gap-2">
      <Link href={session.href} className="text-primary underline underline-offset-2">
        {t.openSession}
      </Link>
      <HolderState look={holderLook(task, session)} session={session} holder={task.holder?.name ?? ""} t={t} />
    </span>
  );
}

/** Who has it and where, and who finished it in its session's place (#466). */
function Hands({ task, t }: { task: TaskWhole; t: TasksCopy }) {
  return (
    <>
      {task.holder && (
        <Fact name={t.takenBy}>
          {task.holder.name}
          {task.holder.station && ` ${fill(t.onStation, { station: task.holder.station.name })}`}
        </Fact>
      )}
      {task.finished_by && <Fact name={t.finish.by}>{task.finished_by.name}</Fact>}
    </>
  );
}

/** The GitHub issue a task came from, linked on GitHub (#491). */
function IssueFact({ task, t }: { task: TaskWhole; t: TasksCopy }) {
  if (!task.issue) {
    return null;
  }
  return (
    <Fact name={t.issue}>
      <a href={task.issue.url} target="_blank" rel="noreferrer" className="inline-flex items-baseline gap-1 text-primary underline underline-offset-2">
        {`${task.issue.repository}#${task.issue.number}: ${task.issue.title}`}
        <Icon icon={ACTION_ICONS.external} />
        <span className="sr-only">{` (${t.issueOpens})`}</span>
      </a>
    </Fact>
  );
}

/** Who posted it and when, which GitHub issue it came from (#491), who has it and where, what it needs, and its session. */
export function Facts({ task, session, t, when }: { task: TaskWhole; session: HolderSession | null; t: TasksCopy; when: (at: string) => string }) {
  const finished = task.state !== "open" && task.state !== "claimed";
  const needs = [task.needs.station?.name, task.needs.coding_agent, task.needs.os].filter(Boolean).join(" · ");
  return (
    <section aria-labelledby="task-details" className={CARD}>
      <h2 id="task-details" className={H2}>
        {t.details}
      </h2>
      <dl className="grid gap-3">
        <Fact name={t.inWorkspace}>{task.workspace.name}</Fact>
        <Fact name={t.posted_at}>
          {task.poster ? `${posterName(task.poster)}, ` : ""}
          <time dateTime={task.created_at}>{when(task.created_at)}</time>
        </Fact>
        <IssueFact task={task} t={t} />
        <Hands task={task} t={t} />
        <Fact name={t.needs}>{needs || t.needsAny}</Fact>
        {(session || !finished) && (
          <Fact name={t.session}>
            <SessionFact task={task} session={session} t={t} />
          </Fact>
        )}
      </dl>
    </section>
  );
}

/** What happened to the task, oldest first; none found means it is older than the workspace's newest activity. */
function History({ events, t, when }: { events: Event[]; t: TasksCopy; when: (at: string) => string }) {
  return (
    <section aria-labelledby="task-history" className={CARD}>
      <h2 id="task-history" className={H2}>
        {t.history}
      </h2>
      {events.length ? (
        <ol className="grid gap-1.5">
          {events.map(e => (
            <li key={e.id} className="grid gap-0.5 text-sm">
              <span>{eventText(e, t)}</span>
              <time dateTime={e.created_at} className="text-label text-muted-foreground tabular-nums">
                {when(e.created_at)}
              </time>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">{t.historyGone}</p>
      )}
    </section>
  );
}

/** A question before an action: what it says, its buttons, what it says when done, and the action. */
export type Ask = { title: string; body: string; keep: string; confirm: string; done: string; run: () => Promise<Done<unknown>> };

/** The confirmation before an action: what it puts at stake, Keep focused first. */
function AskDialog({ asking, setAsking }: { asking: Ask | null; setAsking: (a: Ask | null) => void }) {
  const say = useToast();
  const [busy, setBusy] = useState(false);
  const go = async (a: Ask) => {
    setBusy(true);
    const r = await a.run();
    setBusy(false);
    setAsking(null);
    say(r.ok, r.ok ? a.done : r.error);
  };
  return (
    <Dialog open={asking !== null} onClose={() => setAsking(null)} labelledBy="task-ask">
      {asking && (
        <>
          <DialogTitle id="task-ask">{asking.title}</DialogTitle>
          <p className="text-sm">{asking.body}</p>
          <Confirm
            keep={asking.keep}
            onKeep={() => setAsking(null)}
            confirm={asking.confirm}
            onConfirm={() => {
              go(asking);
            }}
            busy={busy}
          />
        </>
      )}
    </Dialog>
  );
}

/** Handing back asks first, naming who stops working on it. */
export const handBackAsk = (holder: string, t: TasksCopy, run: Ask["run"]): Ask => ({
  title: t.handBackTitle,
  body: fill(t.handBackBody, { name: holder }),
  keep: fill(t.handBackKeep, { name: holder }),
  confirm: t.handBack,
  done: t.handedBack,
  run,
});

/** Cancelling asks first, saying that the agent stops working on it. */
export const cancelAsk = (t: TasksCopy, run: Ask["run"]): Ask => ({
  title: t.cancelTitle,
  body: t.cancelBody,
  keep: t.cancelKeep,
  confirm: t.cancel,
  done: t.cancelled,
  run,
});

type ActionProps = { task: TaskWhole; stalled: boolean; cancel: Ask["run"]; handBack: Ask["run"]; finish?: Finish; t: TasksCopy };

/**
 * Cancel and Hand back while the task is open or claimed, each asking first what it puts at stake; on a task in progress, Mark as done and
 * Mark as failed too, for whoever may finish it (#466): first when its session stopped without a result, last while it works.
 */
export function Actions({ task, stalled, cancel, handBack, finish, t }: ActionProps) {
  const [asking, setAsking] = useState<Ask | null>(null);
  if (task.state !== "open" && task.state !== "claimed") {
    return null;
  }
  const finishing = task.state === "claimed" && finish && <FinishButtons finish={finish} t={t} />;
  return (
    <div className="flex flex-wrap gap-2" data-testid="task-actions">
      {stalled && finishing}
      {task.state === "claimed" && (
        <Button variant="secondary" onClick={() => setAsking(handBackAsk(task.holder?.name ?? t.someone, t, handBack))}>
          <Icon icon={ACTION_ICONS.undo} />
          {t.handBack}
        </Button>
      )}
      <Button variant="outline" onClick={() => setAsking(cancelAsk(t, cancel))}>
        <Icon icon={ACTION_ICONS.revoke} />
        {t.cancel}
      </Button>
      {!stalled && finishing}
      <AskDialog asking={asking} setAsking={setAsking} />
    </div>
  );
}

/** The result, or why it failed, drawn as Markdown as messages are. */
function Result({ task, t }: { task: TaskWhole; t: TasksCopy }) {
  return (
    <section aria-labelledby="task-result" className={CARD}>
      <h2 id="task-result" className={H2}>
        {task.state === "failed" ? t.failedBecause : t.result}
      </h2>
      {task.result ? <Markdown text={task.result} className="text-sm" /> : <p className="text-sm text-muted-foreground">{t.noResult}</p>}
    </section>
  );
}

/** The session went quiet without a result: what that means, and the ways out (its session, or Mark as done and Hand back above). */
export function Stalled({ session, t }: { session: HolderSession | null; t: TasksCopy }) {
  return (
    <section aria-labelledby="task-stalled" className={CARD} data-testid="task-stalled">
      <h2 id="task-stalled" className={H2}>
        {t.stalled}
      </h2>
      <p className="text-sm">{t.stalledHelp}</p>
      {session && (
        <Link href={session.href} className="w-fit text-sm text-primary underline underline-offset-2">
          {t.openSession}
        </Link>
      )}
    </section>
  );
}

type MainProps = { task: TaskWhole; session: HolderSession | null; cancel: Ask["run"]; handBack: Ask["run"]; finish?: Finish; t: TasksCopy };

/** The state, the actions, why it waits or that it stopped, the whole text and the result. */
function Main({ task, session, cancel, handBack, finish, t }: MainProps) {
  const stalled = holderLook(task, session) === "stalled";
  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={STATE_LOOK[task.state]} dot data-testid="task-state">
          {t.states[task.state]}
        </Badge>
        <Actions task={task} stalled={stalled} cancel={cancel} handBack={handBack} finish={finish} t={t} />
      </div>
      {task.state === "open" && <Waiting task={task} t={t} />}
      {stalled && <Stalled session={session} t={t} />}
      <section aria-labelledby="task-text" className={CARD}>
        <h2 id="task-text" className={H2}>
          {t.text}
        </h2>
        <p className="text-sm break-words whitespace-pre-wrap">{task.text}</p>
      </section>
      <Result task={task} t={t} />
    </div>
  );
}

/** The task's page under the shell, where the toasts are. */
function TaskBody({ id, t }: { id: string; t: TasksCopy }) {
  const { task, history, sessions, cancel, handBack, finish } = useTask(id, t);
  const when = useDates("short");
  const session = task ? holderSession(task, sessions) : null;
  if (task === undefined) {
    return null;
  }
  if (task === null) {
    return <p className="text-sm text-muted-foreground">{t.notFound}</p>;
  }
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Main task={task} session={session} cancel={cancel} handBack={handBack} finish={finish} t={t} />
      <div className="grid min-w-0 gap-4">
        <Facts task={task} session={session} t={t} when={when} />
        <History events={history} t={t} when={when} />
      </div>
    </div>
  );
}

/** A task's page (#453): the whole text and result, what happened to it, its session, Cancel and Hand back. What it shows is useTask's. */
export function TaskView({ lang, id }: { lang: Language; id: string }) {
  const t = copyFor(lang).tasks;
  return (
    <AppShell lang={lang} place={{ nav: "tasks", here: t.task }}>
      <Page title={t.task} icon={NAV_ICONS.tasks}>
        <Link href="/tasks" className="flex w-fit items-baseline gap-1 text-sm text-muted-foreground hover:text-foreground">
          <Icon icon={ACTION_ICONS.back} />
          {t.back}
        </Link>
        <TaskBody id={id} t={t} />
      </Page>
    </AppShell>
  );
}
