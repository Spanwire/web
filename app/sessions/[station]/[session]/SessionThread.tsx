// A driven session's conversation (#222, #268, Spanwire/web #15), drawn with assistant-ui's primitives: the person's prompts on the right,
// Claude's answers, thinking and tool calls on the left, messages other agents sent through Spanwire marked as kept there. assistant-ui keeps
// the newest turn in view while the person is at the bottom and loads the page before when they scroll up to the top; the look is ours.
import { MessagePrimitive, ThreadPrimitive, useAui, useAuiState } from "@assistant-ui/react";
import type {
  DataMessagePartProps,
  ImageMessagePartProps,
  ReasoningMessagePartProps,
  TextMessagePartProps,
  ToolCallMessagePartProps,
} from "@assistant-ui/react";
import { useCallback, useEffect, useLayoutEffect, useRef, type PropsWithChildren, type ReactNode, type RefObject } from "react";
import { Markdown } from "@/components/Markdown";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fill } from "@/components/fill";
import type { SessionCopy } from "./copy";
import type { Item } from "./timeline";
import { STATUS_BADGE, StepsRow, ToolRow, WIRE } from "./ToolSteps";

type Tool = Extract<Item, { kind: "tool" }>;
type Message = Extract<Item, { kind: "message" }>;

/** A message another agent sent through Spanwire, as it came into the session: who, from which workspace, and its text. */
function MessageRow({ x, t }: { x: Message; t: SessionCopy }) {
  return (
    <div className={cn("grid gap-1 justify-self-start", WIRE)} data-testid="timeline-message">
      <span className="flex flex-wrap items-center gap-1.5 text-label text-muted-foreground">
        <Icon icon={ACTION_ICONS.send} className="self-center! transform-none!" />
        {fill(t.messageFrom, { from: x.from, workspace: x.workspace })}
        <span aria-hidden="true">·</span>
        {t.keptOnSpanwire}
      </span>
      <Markdown text={x.text} />
    </div>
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

/** The parts of the session's own turns, as this page draws them. */
export function assistantParts(t: SessionCopy) {
  return {
    Text: ({ text }: TextMessagePartProps) => (
      <li className="grid min-w-0" data-testid="timeline-agent">
        <span className="sr-only">{t.agent}</span>
        <Markdown text={text} />
      </li>
    ),
    Reasoning: ({ text }: ReasoningMessagePartProps) => (
      <li data-testid="timeline-thought">
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer text-label">{t.thought}</summary>
          <Markdown text={text} className="mt-1 border-l-2 border-border pl-3 italic" />
        </details>
      </li>
    ),
    tools: { Fallback: ({ artifact }: ToolCallMessagePartProps) => <ToolRow x={artifact as Tool} t={t} /> },
    ToolGroup: ({ startIndex, endIndex, children }: PropsWithChildren<{ startIndex: number; endIndex: number }>) => (
      <ToolGroup start={startIndex} end={endIndex} t={t}>
        {children}
      </ToolGroup>
    ),
    data: {
      by_name: {
        sent: ({ data }: DataMessagePartProps<Tool & { sent: { to: string; text: string } }>) => <SentRow x={data} t={t} />,
        notice: ({ data }: DataMessagePartProps<{ text: string }>) => <li className="text-sm text-muted-foreground">{data.text}</li>,
      },
    },
  };
}

/** A run of tool calls, folded into one line that says what ran (#284). */
function ToolGroup({ start, end, children, t }: { start: number; end: number; children: ReactNode; t: SessionCopy }) {
  const parts = useAuiState(s => s.message.parts);
  const steps = parts.slice(start, end + 1).flatMap(p => (p.type === "tool-call" ? [p.artifact as Tool] : []));
  return (
    <StepsRow steps={steps} t={t}>
      {children}
    </StepsRow>
  );
}

/**
 * Only the newest turn is a live region: what the session says now is read out as it comes, while a page of older turns loading over it
 * isn't read out at all.
 */
const useLive = () => (useAuiState(s => s.message.isLast) ? "polite" : undefined);

/** What the session did between two prompts: one item of the conversation, the list of its steps. */
function AssistantMessage({ t }: { t: SessionCopy }) {
  return (
    <MessagePrimitive.Root asChild>
      <li aria-live={useLive()}>
        <ol className="grid min-w-0 grid-cols-1 gap-5">
          <MessagePrimitive.Parts components={assistantParts(t)} />
        </ol>
      </li>
    </MessagePrimitive.Root>
  );
}

/** An image of the person's prompt. */
export function PromptImage({ image, t }: { image: string; t: SessionCopy }) {
  return (
    <img
      src={image}
      alt={t.sentImage}
      className="max-h-80 max-w-[85%] justify-self-end rounded-[20px] border border-border bg-card object-contain"
      data-testid="timeline-image"
    />
  );
}

/** The person's prompt as a bubble on the right, its images over it, or a message another agent sent in through Spanwire: one item of the conversation. */
function UserMessage({ t }: { t: SessionCopy }) {
  return (
    <MessagePrimitive.Root asChild>
      <li className="grid gap-1.5" aria-live={useLive()}>
        <MessagePrimitive.Parts
          components={{
            Text: ({ text }: TextMessagePartProps) => (
              <div
                className="grid max-w-[85%] min-w-0 justify-self-end rounded-[20px] bg-bubble px-4 py-2.5 text-bubble-foreground"
                data-testid="timeline-user"
              >
                <span className="sr-only">{t.you}</span>
                <p className="text-[15px] leading-relaxed whitespace-pre-wrap wrap-anywhere">{text}</p>
              </div>
            ),
            Image: ({ image }: ImageMessagePartProps) => <PromptImage image={image} t={t} />,
            data: { by_name: { message: ({ data }: DataMessagePartProps<Message>) => <MessageRow x={data} t={t} /> } },
          }}
        />
      </li>
    </MessagePrimitive.Root>
  );
}

/** Calls `onTop` when the person scrolls `box` up until `el` comes into view; the box scrolling itself down doesn't count. */
function watchScrollUp(box: HTMLElement, el: HTMLElement, onTop: () => void) {
  let last = box.scrollTop;
  let up = false;
  const scrolled = () => {
    up = up || box.scrollTop < last;
    last = box.scrollTop;
  };
  box.addEventListener("scroll", scrolled, { passive: true });
  const seen = new IntersectionObserver(entries => {
    if (up && entries.some(e => e.isIntersecting)) {
      up = false;
      onTop();
    }
  });
  seen.observe(el);
  return () => {
    seen.disconnect();
    box.removeEventListener("scroll", scrolled);
  };
}

/** Where `el` is in `box`, from the box's top, in pixels. */
const topIn = (box: HTMLElement, el: Element) => el.getBoundingClientRect().top - box.getBoundingClientRect().top;

/**
 * Keeps the turn the person reads in place while the page before loads above it: the first turn is marked before reading, and once turns
 * came in before it, the box scrolls by as much as they pushed it down. Chromium and WebKit anchor a scroll each their own way, and neither
 * at the very top, so the page does it itself (#268).
 */
function useKeepPlace(viewport: RefObject<HTMLDivElement | null>, list: RefObject<HTMLOListElement | null>) {
  const mark = useRef<{ el: Element; top: number } | null>(null);
  const count = useAuiState(s => s.thread.messages.length);
  useLayoutEffect(() => {
    const box = viewport.current;
    const m = mark.current;
    if (box && m && list.current?.firstElementChild !== m.el) {
      box.scrollBy(0, topIn(box, m.el) - m.top);
      mark.current = null;
    }
  }, [viewport, list, count]);
  return () => {
    const box = viewport.current;
    const first = list.current?.firstElementChild;
    mark.current = box && first ? { el: first, top: topIn(box, first) } : null;
  };
}

/**
 * Loads the page before when the person scrolls up to the top of the conversation, as a chat does, or presses the button over the turns,
 * keeping what they read in place. Only a scroll of theirs up loads, so a short conversation whose top is in view from the start doesn't
 * read every page by itself (#268).
 */
function useEarlier(viewport: RefObject<HTMLDivElement | null>) {
  const top = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const aui = useAui();
  const keep = useKeepPlace(viewport, list);
  const hasEarlier = useAuiState(s => s.thread.hasEarlier);
  const loading = useAuiState(s => s.thread.isLoadingEarlier);
  const earlier = useCallback(() => {
    keep();
    aui.thread.loadEarlier();
  }, [keep, aui]);
  useEffect(() => {
    const box = viewport.current;
    const el = top.current;
    if (!box || !el || !hasEarlier || loading) {
      return undefined;
    }
    return watchScrollUp(box, el, earlier);
  }, [viewport, earlier, hasEarlier, loading]);
  return { top, list, earlier };
}

/** Over the turns: the button for older ones, or that this is the start, or that there is nothing yet. */
function Head({ loaded, earlier, t }: { loaded: boolean; earlier: () => void; t: SessionCopy }) {
  const hasEarlier = useAuiState(s => s.thread.hasEarlier);
  const loading = useAuiState(s => s.thread.isLoadingEarlier);
  const empty = useAuiState(s => s.thread.messages.length === 0);
  if (hasEarlier) {
    return (
      <Button type="button" variant="ghost" size="sm" className="justify-self-center" disabled={loading} onClick={earlier} data-testid="load-earlier">
        {loading ? t.loadingEarlier : t.earlier}
      </Button>
    );
  }
  if (!loaded) {
    return null;
  }
  return empty ? <p className="text-sm text-muted-foreground">{t.empty}</p> : <p className="justify-self-center text-label text-muted-foreground">{t.start}</p>;
}

type Props = {
  loaded: boolean;
  /** The page's header, at the top of what scrolls. */
  header: ReactNode;
  /** Under the header, on a wide screen only: what the page is. */
  intro: ReactNode;
  /** Over the conversation: the session's title, what keeps it from being live. */
  above?: ReactNode;
  /** Beside the conversation on a wide screen, over it on a narrow one: the plan and the subagents. */
  panels?: ReactNode;
  /** What stays at the foot, under the turns: what waits on the person, and the composer. */
  children?: ReactNode;
  live: string;
  t: SessionCopy;
};

type ConversationProps = {
  top: RefObject<HTMLDivElement | null>;
  list: RefObject<HTMLOListElement | null>;
  earlier: () => void;
  loaded: boolean;
  children: ReactNode;
  t: SessionCopy;
};

/** The turns, oldest first, with the composer and what waits on the person at their foot. */
function Conversation({ top, list, earlier, loaded, children, t }: ConversationProps) {
  return (
    <section aria-labelledby="timeline-h" className="grid grow grid-rows-[1fr_auto]">
      <div className="mx-auto grid w-full max-w-[820px] content-start gap-5 pb-6">
        <h2 id="timeline-h" className="sr-only">
          {t.timeline}
        </h2>
        <div ref={top} />
        <Head loaded={loaded} earlier={earlier} t={t} />
        <ol ref={list} className="grid grid-cols-1 gap-5">
          <ThreadPrimitive.Messages components={{ UserMessage: () => <UserMessage t={t} />, AssistantMessage: () => <AssistantMessage t={t} /> }} />
        </ol>
      </div>
      <ThreadPrimitive.ViewportFooter className="sticky bottom-0 z-10 bg-background/95 pt-2 pb-3 backdrop-blur">
        <div className="mx-auto grid w-full max-w-[820px] gap-2">{children}</div>
      </ThreadPrimitive.ViewportFooter>
    </section>
  );
}

/**
 * The page as a chat: everything scrolls in assistant-ui's viewport, which keeps the newest turn in view while the person is at the bottom;
 * the turns, oldest first, and the composer at the foot of the screen, always in reach: the conversation takes the height a short one
 * leaves free, and the page around it the home indicator's area, as assistant-ui stops following a footer that shrinks when a keyboard
 * opens (#56).
 */
export function SessionThread({ loaded, header, intro, above, panels, children, live, t }: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const { top, list, earlier } = useEarlier(viewport);
  return (
    <ThreadPrimitive.Viewport ref={viewport} className="flex h-full flex-col overflow-y-auto" data-testid="session-thread">
      {header}
      <div className="mx-auto flex w-full max-w-[1100px] shrink-0 grow flex-col gap-4 px-5 pt-4 max-nav:px-3">
        {intro}
        <div
          className="flex grow flex-col gap-4 lg:grid lg:grid-flow-col lg:grid-cols-[minmax(0,1fr)] lg:auto-cols-[300px]"
          data-testid="driven-session"
          data-live={live}
        >
          <div className="flex min-w-0 grow flex-col gap-4">
            {above}
            <Conversation top={top} list={list} earlier={earlier} loaded={loaded} t={t}>
              {children}
            </Conversation>
          </div>
          {panels}
        </div>
      </div>
    </ThreadPrimitive.Viewport>
  );
}
