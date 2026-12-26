// One task on the board (#453): its first lines, linking to its page — an issue's task shows its issue's title and links to the issue (#491);
// who has it, on which station, since when; "Needs you" from its holder's live session, one click to that session; and for an open task, in
// plain words, why it waits, with the way to the setting.
import Link from "@/components/Link";
import type { SessionView, Task } from "@/client/types";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon, TONE_ICONS } from "@/components/icons";
import { Badge, badgeVariants } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { FinishButtons, type Finish } from "./FinishTask";
import {
  firstLines,
  holderLook,
  holderSession,
  posterName,
  sinceOf,
  waitingLinks,
  waitingText,
  type HolderLook,
  type HolderSession,
  type TasksCopy,
} from "./board";

const STATE_LOOK = { done: "success", failed: "destructive", cancelled: "neutral" } as const;

/** Why an open task waits, and the links that would start it. */
export function Waiting({ task, t }: { task: Pick<Task, "waiting">; t: TasksCopy }) {
  const w = task.waiting;
  if (!w) {
    return null;
  }
  return (
    <div className="grid gap-1 text-sm text-muted-foreground" data-testid="waiting">
      <p>{waitingText(w, t)}</p>
      {waitingLinks(w, t).map(l => (
        <Link key={l.href} href={l.href} className="w-fit text-primary underline underline-offset-2">
          {l.label}
        </Link>
      ))}
    </div>
  );
}

/** A badge that opens the holder's session, named for a screen reader by what it says and where it leads. */
function SessionBadge({ href, label, word, variant }: { href: string; label: string; word: string; variant: "warning" | "neutral" }) {
  return (
    <Link href={href} aria-label={label} className={cn(badgeVariants({ variant }), "relative z-10 hover:underline")}>
      <span aria-hidden="true" className="icon-middle size-1.5 shrink-0 rounded-full bg-current" />
      {word}
    </Link>
  );
}

type StateProps = { look: HolderLook; session: HolderSession | null; holder: string; t: TasksCopy };

/** How the holder is doing: "Needs you" and "Stopped without a result" open its session; "Working" only while it works; else nothing. */
export function HolderState({ look, session, holder, t }: StateProps) {
  if (look === "working") {
    return (
      <Badge variant="success" dot>
        {t.working}
      </Badge>
    );
  }
  if (look === null) {
    return null;
  }
  const word = look === "needs_you" ? t.needsYou : t.stalled;
  if (!session) {
    return <Badge variant="neutral">{word}</Badge>;
  }
  const label = fill(look === "needs_you" ? t.needsYouOpen : t.stalledOpen, { agent: holder });
  return <SessionBadge href={session.href} label={label} word={word} variant={look === "needs_you" ? "warning" : "neutral"} />;
}

/** Who has the task, who finished it in its session's place (#466), or who posted it while nobody has it. */
export function whoOf(task: Task, t: TasksCopy): string | null {
  if (task.finished_by) {
    return fill(task.state === "failed" ? t.finish.failedBy : t.finish.doneBy, { name: task.finished_by.name });
  }
  if (task.holder) {
    return fill(task.state === "claimed" ? t.heldBy : t.doneBy, { name: task.holder.name });
  }
  return task.poster && fill(t.postedBy, { name: posterName(task.poster) });
}

/** Who has the task, where, and since when, in one line; an issue's task links to its issue (#491), above the link that covers the card. */
function Facts({ task, session, t, when }: { task: Task; session: HolderSession | null; t: TasksCopy; when: (at: string) => string }) {
  const at = sinceOf(task);
  const station = session?.station ?? task.holder?.station?.name;
  const who = whoOf(task, t);
  return (
    <p className="flex flex-wrap items-baseline gap-x-1.5 text-label text-muted-foreground">
      {task.issue && (
        <a
          href={task.issue.url}
          target="_blank"
          rel="noreferrer"
          className="relative z-10 inline-flex items-baseline gap-1 text-primary underline underline-offset-2"
        >
          {`${task.issue.repository}#${task.issue.number}`}
          <Icon icon={ACTION_ICONS.external} />
          <span className="sr-only">{` (${t.issueOpens})`}</span>
        </a>
      )}
      {who && <span>{who}</span>}
      {station && <span>{fill(t.onStation, { station })}</span>}
      <time dateTime={at} className="tabular-nums">
        {task.state === "open" || task.state === "claimed" ? fill(t.since, { when: when(at) }) : when(at)}
      </time>
    </p>
  );
}

/** A finished task's state as a word with its colour. */
function Finished({ task, t }: { task: Task; t: TasksCopy }) {
  if (task.state !== "done" && task.state !== "failed" && task.state !== "cancelled") {
    return null;
  }
  return (
    <Badge variant={STATE_LOOK[task.state]}>
      {task.state !== "cancelled" && <Icon icon={TONE_ICONS[task.state]} />}
      {t.states[task.state]}
    </Badge>
  );
}

/** Mark as done and Mark as failed on a stalled card, above the link that covers it. */
function CardFinish({ finish, t }: { finish: Finish; t: TasksCopy }) {
  return (
    <div className="relative z-10 flex flex-wrap gap-2" data-testid="task-finish">
      <FinishButtons finish={finish} small t={t} />
    </div>
  );
}

type CardProps = { task: Task; sessions: SessionView[]; finish?: (task: Task) => Finish; t: TasksCopy; when: (at: string) => string };

/**
 * One task as a card; the whole card opens the task, "Needs you" and "Stopped without a result" open its session, and a stalled task offers
 * Mark as done and Mark as failed right there (#466).
 */
export function TaskCard({ task, sessions, finish, t, when }: CardProps) {
  const session = task.state === "claimed" ? holderSession(task, sessions) : null;
  const look = holderLook(task, session);
  return (
    <li
      data-testid="task"
      data-state={task.state}
      className="relative grid gap-1.5 rounded-xl border border-border bg-card p-3 focus-within:ring-2 focus-within:ring-ring hover:bg-muted/50"
    >
      <Link href={task.path} className="text-sm break-words whitespace-pre-line outline-none after:absolute after:inset-0 after:rounded-xl line-clamp-3">
        {task.issue ? task.issue.title : firstLines(task.text)}
      </Link>
      <Facts task={task} session={session} t={t} when={when} />
      {(look || task.state !== "open") && (
        <div className="flex flex-wrap gap-2 empty:hidden">
          <HolderState look={look} session={session} holder={task.holder?.name ?? ""} t={t} />
          <Finished task={task} t={t} />
        </div>
      )}
      {look === "stalled" && finish && <CardFinish finish={finish(task)} t={t} />}
      {task.state === "open" && (
        <div className="relative z-10">
          <Waiting task={task} t={t} />
        </div>
      )}
    </li>
  );
}
