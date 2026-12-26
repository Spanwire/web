// The tool calls of a driven session's conversation (#222), folded as the Claude app folds them (#284): a run of steps is one line that
// says what ran ("2 commands run ›", or the step running now) and opens to show each step with its files, diffs and output. assistant-ui
// groups the run (its ToolGroup); each step comes as a tool-call part with its row as the artifact.
import type { ReactNode } from "react";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { fill } from "@/components/fill";
import type { SessionCopy } from "./copy";
import { sendsMessage, toolTitle, type Diff, type Item } from "./timeline";

type Tool = Extract<Item, { kind: "tool" }>;

/** The badge colour of a tool call's status; the word always stands in it. */
export const STATUS_BADGE: Record<string, "warning" | "success" | "destructive" | "neutral"> = {
  pending: "neutral",
  in_progress: "warning",
  completed: "success",
  failed: "destructive",
};

/** A message on Spanwire: the green edge of the wire, so it reads apart from the session's own turns. */
export const WIRE = "rounded-md border-l-2 border-success bg-muted/50 py-1.5 pr-2 pl-3";

/** The changes a tool call made, each file folded away. */
function Diffs({ diffs, t }: { diffs: Diff[]; t: SessionCopy }) {
  return diffs.map(d => (
    <details key={d.path} className="text-data">
      <summary className="cursor-pointer">{fill(t.diff, { path: d.path })}</summary>
      <pre className="mt-1 max-h-80 overflow-auto rounded-md bg-muted p-2 font-mono text-label whitespace-pre-wrap">
        {d.oldText !== null && d.oldText.split("\n").map((l, i) => <span key={`o${i}`} className="block text-destructive">{`- ${l}`}</span>)}
        {d.newText.split("\n").map((l, i) => (
          <span key={`n${i}`} className="block">{`+ ${l}`}</span>
        ))}
      </pre>
    </details>
  ));
}

/** A tool call: its title and status, the files it touched, its diffs and its output. */
export function ToolRow({ x, t }: { x: Tool; t: SessionCopy }) {
  const status = (t as Record<string, string>)[`toolStatus_${x.status}`] ?? x.status;
  const wire = sendsMessage(x.title);
  return (
    <li className={cn("grid grid-cols-1 gap-1.5", wire && WIRE)} data-testid="tool-call" data-status={x.status}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-data break-all">{stepName(x, t)}</span>
        {x.status !== "completed" && (
          <Badge variant={STATUS_BADGE[x.status] ?? "neutral"} dot>
            {status}
          </Badge>
        )}
        {wire && <span className="text-label text-muted-foreground">{t.keptOnSpanwire}</span>}
      </div>
      {x.files.length > 0 && <p className="font-mono text-label text-muted-foreground break-all">{x.files.join(" · ")}</p>}
      <Diffs diffs={x.diffs} t={t} />
      {x.output && (
        <details className="text-data">
          <summary className="cursor-pointer">{t.output}</summary>
          <pre className="mt-1 max-h-80 overflow-auto rounded-md bg-muted p-2 font-mono text-label whitespace-pre-wrap">{x.output}</pre>
          {x.truncated && <p className="text-label text-muted-foreground">{t.truncated}</p>}
        </details>
      )}
    </li>
  );
}

/** What a run of steps says folded: the one running now, else how many of each kind ("3 commands, 1 tool"), and how many failed. */
function stepsText(steps: Tool[], t: SessionCopy): string {
  const running = steps.findLast(x => x.status === "in_progress" || x.status === "pending");
  if (running) {
    return stepName(running, t);
  }
  const failed = steps.filter(x => x.status === "failed").length;
  const parts = countsOf(steps, t as Record<string, string>);
  const ran = parts.join(", ");
  return failed ? `${ran} · ${fill(t.stepsFailed, { n: String(failed) })}` : ran;
}

/**
 * How many steps ran: a run of one kind says it ("3 commands run", or "2 steps" for a kind without words); a mixed run names each kind
 * plainly, in the order they first ran ("3 commands, 1 tool").
 */
function countsOf(steps: Tool[], words: Record<string, string>): string[] {
  const counts = new Map<string, number>();
  for (const x of steps) {
    const kind = words[`many_${x.toolKind}`] ? `_${x.toolKind}` : "";
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  const say = (one: string, many: string, n: number) => (n === 1 ? words[one]! : fill(words[many]!, { n: String(n) }));
  if (counts.size === 1) {
    const [kind] = [...counts.keys()];
    return [say(`step${kind}`, `steps${kind}`, steps.length)];
  }
  return [...counts].map(([kind, n]) => say(`one${kind}`, `many${kind}`, n));
}

/** What a step is called: its title, else the tool's own name, else its kind; "Tool" only when the agent said none of them. */
export function stepName(x: Tool, t: SessionCopy): string {
  const kind = (t as Record<string, string>)[`kind_${x.toolKind}`];
  return toolTitle(x.title) || toolTitle(x.name) || kind || t.tool;
}

/** A run of tool calls folded into one line, as the Claude app does ("2 commands run ›"): it opens to the list of its steps, drawn as `children`. */
export function StepsRow({ steps, children, t }: { steps: Tool[]; children: ReactNode; t: SessionCopy }) {
  const running = steps.some(x => x.status === "in_progress" || x.status === "pending");
  return (
    <li data-testid="tool-steps" data-running={running}>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-1 text-sm text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
          {running && <span className="status-dot animate-pulse text-warning" aria-hidden="true" />}
          <span className="min-w-0 truncate">{stepsText(steps, t)}</span>
          <Icon icon={ACTION_ICONS.expand} className="shrink-0 self-center! transition-transform group-open:rotate-90" />
        </summary>
        <ol className="mt-2 grid grid-cols-1 gap-3 border-l-2 border-border pl-3">{children}</ol>
      </details>
    </li>
  );
}
