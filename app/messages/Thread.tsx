// One conversation of the chat (#239): who it is with (their state, and their driven session when they run in one), the messages as
// bubbles, newest at the bottom, and the composer pinned underneath. Opening it marks the other side's messages read.
import { useDates } from "next-app-kit-ui";
import Link from "@/components/Link";
import { useEffect, useRef } from "react";
import type { ChatLine, Conversation } from "@/client/types";
import type { Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { readConversation } from "./messages";
import { Composer } from "./Composer";
import { dayOf, type Clock } from "./clock";

/** The other side's state: a person, live, or idle. */
function StateBadge({ c, t }: { c: Conversation; t: Copy["chat"] }) {
  const info = c.agentInfo;
  if (!info) {
    return null;
  }
  if (info.kind === "person") {
    return <Badge variant="outline">{t.personAgent}</Badge>;
  }
  return (
    <Badge variant={info.idle ? "neutral" : "success"} dot>
      {info.idle ? t.idle : t.live}
    </Badge>
  );
}

/** The thread's header: back to the list on a phone, the name, its owner when not the person, its state, and its session. */
function ThreadHead({ c, you, t }: { c: Conversation; you: string; t: Copy["chat"] }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
      <Link href="/messages" className="nav:hidden" aria-label={t.back}>
        <Icon icon={ACTION_ICONS.back} />
      </Link>
      <h2 className="text-[13px] font-semibold">{c.agent}</h2>
      {c.person !== you && <span className="text-[12px] text-muted-foreground">{c.person}</span>}
      <StateBadge c={c} t={t} />
      {c.session && (
        <Link
          href={`/sessions/${encodeURIComponent(c.session.station)}/${encodeURIComponent(c.session.session)}`}
          className="ml-auto inline-flex items-center gap-1 text-[12px] text-primary underline-offset-4 hover:underline"
        >
          {t.openSession}
          <Icon icon={ACTION_ICONS.to} />
        </Link>
      )}
    </div>
  );
}

/** One message as a bubble: the person's on the right, the other side's on the left; the person's say sent or read. */
function Bubble({ line, t }: { line: ChatLine; t: Copy["chat"] }) {
  const time = useDates("clock");
  return (
    <li className={cn("flex", line.mine ? "justify-end" : "justify-start")} data-testid="chat-line" data-mine={line.mine}>
      <div className={cn("max-w-[min(36rem,85%)] rounded-lg px-3 py-1.5", line.mine ? "bg-primary-soft" : "bg-muted")}>
        <p className="text-[13px] break-words whitespace-pre-wrap">{line.text}</p>
        <p className="mt-0.5 text-right text-[11px] text-muted-foreground">
          <time dateTime={line.at}>{time(line.at)}</time>
          {line.mine && ` · ${line.read ? t.read : t.sent}`}
        </p>
      </div>
    </li>
  );
}

/** A day's heading between the lines. */
function DayHead({ day }: { day: string }) {
  return <li className="py-1 text-center text-[11px] text-faint">{day}</li>;
}

/** The lines with a day heading wherever the day changes. */
function Lines({ lines, clock, t }: { lines: ChatLine[]; clock: Clock; t: Copy["chat"] }) {
  return (
    <ol className="grid gap-1.5">
      {lines.flatMap((line, i) => {
        const d = dayOf(line.at, clock, t);
        const head = i > 0 && dayOf(lines[i - 1]!.at, clock, t) === d ? [] : [<DayHead key={`d-${line.id}`} day={d} />];
        return [...head, <Bubble key={line.id} line={line} t={t} />];
      })}
    </ol>
  );
}

type ThreadProps = { c: Conversation; you: string; clock: Clock; maxText: number; onSent: (text: string) => void; onRead: () => void; t: Copy["chat"] };

/** A conversation: its header, its lines scrolled to the newest, and the composer. */
export function Thread({ c, you, clock, maxText, onSent, onRead, t }: ThreadProps) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [c.lines.length]);
  useEffect(() => {
    if (c.unread > 0) {
      // Not read is no error: the next open reads it again.
      readConversation({ agent: c.agent, person: c.person }).then(
        r => r.ok && onRead(),
        () => {},
      );
    }
  }, [c.key, c.unread, c.agent, c.person, onRead]);
  return (
    <section aria-label={c.agent} className="flex min-h-0 flex-1 flex-col">
      <ThreadHead c={c} you={you} t={t} />
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3" data-testid="thread">
        <Lines lines={c.lines} clock={clock} t={t} />
        <div ref={end} />
      </div>
      <Composer
        to={[{ agent: c.agent, person: c.person }]}
        workspaces={c.agentInfo?.workspaces ?? []}
        label={fill(t.composerLabel, { name: c.agent })}
        maxText={maxText}
        onSent={onSent}
        t={t}
      />
    </section>
  );
}
