// The live message log: time, from and to, the text, and its state in words (waiting, delivered, read, rejected; #409). A row that just arrived
// flashes once and its text resolves from glyphs; under reduced motion it simply appears.
import { useDates } from "next-app-kit-ui";
import { useEffect, useMemo, useState } from "react";
import type { GridMessage, GridRejection } from "@/client/types";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { glyph } from "./motion";

/** The strings the log needs, plain so a client component can take them. */
export type LogCopy = {
  logLabel: string;
  routeTo: string;
  delivered: string;
  read: string;
  waiting: string;
  rejected: string;
  rejectedReason: string;
  noMessages: string;
  colTime: string;
  colRoute: string;
  colText: string;
  colState: string;
};

/** One line of the log: a message, or a send that was refused. */
export type LogRow = { kind: "message"; at: string; message: GridMessage } | { kind: "rejected"; at: string; rejection: GridRejection };

/** Messages and refusals in one list, newest first. */
export function logRows(messages: GridMessage[], rejected: GridRejection[] | null): LogRow[] {
  return [
    ...messages.map((m): LogRow => ({ kind: "message", at: m.createdAt, message: m })),
    ...(rejected ?? []).map((r): LogRow => ({ kind: "rejected", at: r.createdAt, rejection: r })),
  ].sort(newestFirst);
}

function newestFirst(a: LogRow, b: LogRow): number {
  if (a.at === b.at) {
    return 0;
  }
  return a.at < b.at ? 1 : -1;
}

const rowKey = (r: LogRow) => (r.kind === "message" ? `m${r.message.id}` : `r${r.rejection.id}`);

/** The decode's next step, and the end of its timer at the last one. */
function next(step: number, timer: ReturnType<typeof setInterval> | undefined): number {
  if (step >= 10) {
    clearInterval(timer);
    return 10;
  }
  return step + 1;
}

/** Text that resolves from glyphs, left to right, in ten steps. */
function Decode({ text, run }: { text: string; run: boolean }) {
  const [step, setStep] = useState(run ? 0 : 10);
  useEffect(() => {
    const id = run ? setInterval(() => setStep(s => next(s, id)), 45) : undefined;
    return () => clearInterval(id);
  }, [run]);
  const shown = useMemo(() => {
    if (step >= 10) {
      return text;
    }
    const k = Math.floor((text.length * step) / 10);
    return text.slice(0, k) + Array.from(text.slice(k, k + 120), c => (c === " " ? " " : glyph())).join("");
  }, [text, step]);
  return (
    <>
      <span aria-hidden={step < 10}>{shown}</span>
      {step < 10 && <span className="sr-only">{text}</span>}
    </>
  );
}

/** Waiting until it reaches the agent, delivered when a wake carried it whole into the agent's session, read when the agent asked for it. */
type LogState = GridMessage["state"] | "rejected";
const STATE_BADGE = { waiting: "warning", delivered: "success", read: "neutral", rejected: "destructive" } as const;

function stateOf(r: LogRow): LogState {
  if (r.kind === "rejected") {
    return "rejected";
  }
  return r.message.state;
}

/** Who a row is from and to, and its text: a refusal says why. */
function contentOf(r: LogRow, t: LogCopy) {
  if (r.kind === "message") {
    return { from: r.message.from, to: r.message.to, text: r.message.text };
  }
  return { from: r.rejection.from || "?", to: r.rejection.to.join(", ") || "?", text: fill(t.rejectedReason, { reason: r.rejection.reason }) };
}

/** One row of the log: when, from and to, the text (decoding when it just arrived) and its state in words. */
function LogLine({ row: r, isNew, t }: { row: LogRow; isNew: boolean; t: LogCopy }) {
  const time = useDates("tick");
  const { from, to, text } = contentOf(r, t);
  const state = stateOf(r);
  return (
    <li
      data-testid="log-row"
      className={cn(
        "grid grid-cols-[64px_minmax(0,230px)_minmax(0,1fr)_auto] items-baseline gap-3 border-b border-grid px-3 py-[5px] max-nav:grid-cols-[56px_minmax(0,1fr)_auto]",
        isNew && "row-new",
      )}
    >
      <time dateTime={r.at} className="text-faint">
        {time(r.at)}
      </time>
      <span className="flex min-w-0 items-baseline gap-1 overflow-hidden whitespace-nowrap">
        <span className="truncate">{from}</span>
        <Icon icon={ACTION_ICONS.to} className="text-signal" />
        <span className="sr-only">{t.routeTo}</span>
        <span className="truncate">{to}</span>
      </span>
      <span className="min-w-0 truncate text-muted-foreground max-nav:hidden" title={text}>
        <Decode text={text.replace(/\s+/g, " ")} run={isNew} />
      </span>
      <Badge variant={STATE_BADGE[state]} dot>
        {t[state]}
      </Badge>
    </li>
  );
}

/** The live message log, newest first; rows in `fresh` flash and decode unless motion is reduced. */
export function MessageLog({ rows, fresh, reduce, t, className }: { rows: LogRow[]; fresh: Set<string>; reduce: boolean; t: LogCopy; className?: string }) {
  if (!rows.length) {
    return <p className="px-3 py-4 text-data text-muted-foreground">{t.noMessages}</p>;
  }
  return (
    <ol aria-label={t.logLabel} className={cn("tabular-nums text-label leading-[1.4]", className)}>
      {rows.map(r => (
        <LogLine key={rowKey(r)} row={r} isNew={fresh.has(rowKey(r)) && !reduce} t={t} />
      ))}
    </ol>
  );
}
