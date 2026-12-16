// A driven session's conversation (#222, #239): the person's prompts on the right, Claude's answers, thinking and tool calls on the left,
// and messages other agents sent through Spanwire marked as kept there; oldest first, read as a chat (#268): text is Markdown, the page
// opens at the newest turn and follows new ones while the person is at the bottom. The station keeps the session's history, Spanwire only
// relays it (ADR 0055). Older turns load when the person scrolls up to the top, and the turn they were reading stays where it was.
import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { Markdown } from "@/components/Markdown";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fill } from "@/components/fill";
import type { SessionCopy } from "./copy";
import { drawn, type Item } from "./timeline";
import { STATUS_BADGE, StepsRow, ToolRow, WIRE } from "./ToolSteps";

type Tool = Extract<Item, { kind: "tool" }>;
/** A message another agent sent through Spanwire, as it came into the session: who, from which workspace, and its text. */
function MessageRow({ x, t }: { x: Extract<Item, { kind: "message" }>; t: SessionCopy }) {
  return (
    <li className={cn("grid gap-1 justify-self-start", WIRE)} data-testid="timeline-message">
      <span className="flex flex-wrap items-center gap-1.5 text-label text-muted-foreground">
        <Icon icon={ACTION_ICONS.send} className="self-center! transform-none!" />
        {fill(t.messageFrom, { from: x.from, workspace: x.workspace })}
        <span aria-hidden="true">·</span>
        {t.keptOnSpanwire}
      </span>
      <Markdown text={x.text} />
    </li>
  );
}

/** A message the session sent through Spanwire (its send_message call), as its reply: to whom, its text, and whether it failed. */
function SentRow({ x, t }: { x: Tool & { sent: { to: string; text: string } }; t: SessionCopy }) {
  const status = (t as Record<string, string>)[`toolStatus_${x.status}`] ?? x.status;
  return (
    <li className={cn("grid gap-1 justify-self-start", WIRE)} data-testid="timeline-sent" data-status={x.status}>
      <span className="flex flex-wrap items-center gap-1.5 text-label text-muted-foreground">
        <Icon icon={ACTION_ICONS.send} className="self-center! transform-none!" />
        {fill(t.messageTo, { to: x.sent.to })}
        <span aria-hidden="true">·</span>
        {t.keptOnSpanwire}
        {x.status !== "completed" && (
          <Badge variant={STATUS_BADGE[x.status] ?? "neutral"} dot>
            {status}
          </Badge>
        )}
      </span>
      <Markdown text={x.sent.text} />
      {x.status === "failed" && x.output && (
        <details className="text-data">
          <summary className="cursor-pointer">{t.output}</summary>
          <pre className="mt-1 max-h-80 overflow-auto rounded-md bg-muted p-2 font-mono text-label whitespace-pre-wrap">{x.output}</pre>
        </details>
      )}
    </li>
  );
}

/** A turn of text: the person's prompt as a bubble on the right, Claude's thinking folded away, its answer as Markdown. */
function TextRow({ x, t }: { x: Extract<Item, { kind: "user" | "thought" | "agent" }>; t: SessionCopy }) {
  if (x.kind === "user") {
    return (
      <li className="grid max-w-[85%] min-w-0 justify-self-end rounded-[20px] bg-bubble px-4 py-2.5 text-bubble-foreground" data-testid="timeline-user">
        <span className="sr-only">{t.you}</span>
        <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">{x.text}</p>
      </li>
    );
  }
  if (x.kind === "thought") {
    return (
      <li data-testid="timeline-thought">
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer text-label">{t.thought}</summary>
          <Markdown text={x.text} className="mt-1 border-l-2 border-border pl-3 italic" />
        </details>
      </li>
    );
  }
  return (
    <li className="grid min-w-0" data-testid={`timeline-${x.kind}`}>
      <span className="sr-only">{t.agent}</span>
      <Markdown text={x.text} />
    </li>
  );
}

/** One row of the conversation: the person's prompt on the right, everything else on the left. */
function Row({ x, t }: { x: Item; t: SessionCopy }) {
  if (x.kind === "tool" && x.sent) {
    return <SentRow x={{ ...x, sent: x.sent }} t={t} />;
  }
  if (x.kind === "tool") {
    return <ToolRow x={x} t={t} />;
  }
  if (x.kind === "message") {
    return <MessageRow x={x} t={t} />;
  }
  if (x.kind === "notice") {
    return <li className="text-sm text-muted-foreground">{x.text}</li>;
  }
  return <TextRow x={x} t={t} />;
}

/** Marks `scrolled` when the person scrolls anything up; the page scrolling itself down to the newest turn doesn't count. */
function useScrolledUp(scrolled: RefObject<boolean>) {
  useEffect(() => {
    const tops = new WeakMap<EventTarget, number>();
    const mark = (e: Event) => {
      const box = (e.target === document ? document.scrollingElement : e.target) as Element | null;
      if (!box) {
        return;
      }
      const last = tops.get(box);
      if (last !== undefined && box.scrollTop < last) {
        scrolled.current = true;
      }
      tops.set(box, box.scrollTop);
    };
    document.addEventListener("scroll", mark, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", mark, { capture: true });
  }, [scrolled]);
}

/**
 * Loads the page before when the person scrolls up to the top of the conversation, as a chat does; the button stays for the keyboard.
 * Only a scroll of theirs up loads: a short conversation whose top is in view from the start doesn't read every page by itself, nor does
 * the page scrolling down to the newest turn (#268).
 */
function useEarlierOnScroll(before: string | null, busy: boolean, onEarlier: () => void) {
  const top = useRef<HTMLDivElement>(null);
  const load = useRef(onEarlier);
  const scrolled = useRef(false);
  useEffect(() => {
    load.current = onEarlier;
  }, [onEarlier]);
  useScrolledUp(scrolled);
  useEffect(() => {
    const el = top.current;
    if (!el || !before || busy) {
      return undefined;
    }
    const seen = new IntersectionObserver(entries => {
      if (scrolled.current && entries.some(e => e.isIntersecting)) {
        scrolled.current = false;
        load.current();
      }
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, [before, busy]);
  return top;
}

/** The element the page scrolls in: the shell's main, or the document. */
function scrollerOf(el: HTMLElement | null): HTMLElement {
  return (el?.closest("main") as HTMLElement | null) ?? (document.scrollingElement as HTMLElement);
}

const NEAR_BOTTOM = 120;

/**
 * Whether the person stays at the bottom of the page, and how far above it they read. Only a scroll up of theirs lets go of the bottom;
 * the page growing under them (a new turn, what waits on them) doesn't.
 */
function useScrollMark(end: RefObject<HTMLDivElement | null>) {
  const markRef = useRef({ atBottom: true, fromBottom: 0, top: 0 });
  useEffect(() => {
    const box = scrollerOf(end.current);
    const target: HTMLElement | Document = box === document.scrollingElement ? document : box;
    const mark = () => {
      const fromBottom = box.scrollHeight - box.scrollTop - box.clientHeight;
      const up = box.scrollTop < markRef.current.top;
      const atBottom = fromBottom < NEAR_BOTTOM || (markRef.current.atBottom && !up);
      markRef.current = { atBottom, fromBottom, top: box.scrollTop };
    };
    target.addEventListener("scroll", mark, { passive: true });
    return () => target.removeEventListener("scroll", mark);
  }, [end]);
  return markRef;
}

/** Scrolls the page so that `fromBottom` pixels are left under what it shows (0: the bottom). */
function scrollAbove(box: HTMLElement, fromBottom: number) {
  box.scrollTop = box.scrollHeight - box.clientHeight - fromBottom;
}

/** While the person stays at the bottom, the page follows whatever grows in it: a turn's text, a tool's output, what waits on them. */
function useFollowGrowth(end: RefObject<HTMLDivElement | null>, markRef: RefObject<{ atBottom: boolean; fromBottom: number; top: number }>) {
  useEffect(() => {
    const box = scrollerOf(end.current);
    const follow = new ResizeObserver(() => {
      if (markRef.current.atBottom) {
        scrollAbove(box, 0);
      }
    });
    for (const child of Array.from(box.children)) {
      follow.observe(child);
    }
    return () => follow.disconnect();
  }, [end, markRef]);
}

/**
 * Keeps the newest turn in view (#268): the first page opens at the bottom, a new turn scrolls it down while the person is at the bottom
 * (not while they read further up), and older turns put in above leave the turn they were reading where it was.
 */
function useStickToBottom(end: RefObject<HTMLDivElement | null>, items: Item[], loaded: boolean) {
  const markRef = useScrollMark(end);
  useFollowGrowth(end, markRef);
  const openedRef = useRef(false);
  const firstRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    const top = items[0]?.key ?? null;
    const prepended = firstRef.current !== null && top !== firstRef.current;
    firstRef.current = top;
    if (!loaded || items.length === 0) {
      return;
    }
    const box = scrollerOf(end.current);
    if (!openedRef.current || markRef.current.atBottom) {
      openedRef.current = true;
      scrollAbove(box, 0);
      markRef.current = { atBottom: true, fromBottom: 0, top: box.scrollTop };
    } else if (prepended) {
      scrollAbove(box, markRef.current.fromBottom);
    }
  }, [end, items, loaded, markRef]);
}

type Props = {
  items: Item[];
  before: string | null;
  loaded: boolean;
  busy: boolean;
  onEarlier: () => void;
  /** What stays at the foot of the page, under the turns: what waits on the person, the composer and the session's settings. */
  children?: ReactNode;
  t: SessionCopy;
};

type HeadProps = { before: string | null; loaded: boolean; busy: boolean; count: number; onEarlier: () => void; t: SessionCopy };

/** Over the turns: the button for older ones, or that this is the start, or that there is nothing yet. */
function Head({ before, loaded, busy, count, onEarlier, t }: HeadProps) {
  if (before) {
    return (
      <Button type="button" variant="ghost" size="sm" className="justify-self-center" disabled={busy} onClick={onEarlier}>
        {busy ? t.loadingEarlier : t.earlier}
      </Button>
    );
  }
  if (!loaded) {
    return null;
  }
  if (count === 0) {
    return <p className="text-sm text-muted-foreground">{t.empty}</p>;
  }
  return <p className="justify-self-center text-label text-muted-foreground">{t.start}</p>;
}

/** The conversation as a chat: the turns, oldest first, and the composer at the foot of the page, always in reach. */
export function SessionTimeline({ items, before, loaded, busy, onEarlier, children, t }: Props) {
  const top = useEarlierOnScroll(before, busy, onEarlier);
  const end = useRef<HTMLDivElement>(null);
  useStickToBottom(end, items, loaded);
  return (
    <section aria-labelledby="timeline-h" className="grid min-h-full grid-rows-[1fr_auto]">
      <div className="mx-auto grid w-full max-w-[820px] content-start gap-5 pb-6">
        <h2 id="timeline-h" className="sr-only">
          {t.timeline}
        </h2>
        <div ref={top} />
        <Head before={before} loaded={loaded} busy={busy} count={items.length} onEarlier={onEarlier} t={t} />
        <ol className="grid gap-5" aria-live="polite">
          {drawn(items).map(d => ("steps" in d ? <StepsRow key={d.key} steps={d.steps} t={t} /> : <Row key={d.key} x={d.item} t={t} />))}
        </ol>
        <div ref={end} />
      </div>
      <div className="sticky bottom-0 z-10 bg-background/95 pt-2 pb-3 backdrop-blur">
        <div className="mx-auto grid w-full max-w-[820px] gap-2">{children}</div>
      </div>
    </section>
  );
}
