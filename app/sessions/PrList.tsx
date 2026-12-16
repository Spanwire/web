// A session's pull requests in the Sessions table: one chip each with its checks as an icon, past three behind "+N more" (#236).
import { useState } from "react";
import { CHECK_ICONS, Icon } from "@/components/icons";
import type { SessionView } from "@/client/types";
import { fill } from "@/components/fill";
import type { SessionsCopy } from "./copy";
import { prsOf } from "./session-text";

const PR_SHOWN = 3;
const CHECK_TONE: Record<string, string> = { passing: "text-success", failing: "text-destructive", pending: "text-warning" };

/** One pull request as a chip: its repository and number, its checks as an icon (and in words for screen readers). */
function PrChip({ p, t }: { p: ReturnType<typeof prsOf>[number]; t: SessionsCopy }) {
  const checks = p.checks && p.checks !== "none" ? p.checks : null;
  const glyph = checks ? CHECK_ICONS[checks as keyof typeof CHECK_ICONS] : undefined;
  const words = checks ? (t[`checks_${checks}` as keyof SessionsCopy] ?? checks) : undefined;
  return (
    <li>
      <a
        href={p.url}
        target="_blank"
        rel="noreferrer"
        title={words ? `${p.label} · ${words}` : p.label}
        className="inline-flex max-w-full items-center gap-1 rounded-sm border border-border px-1.5 py-px hover:bg-muted"
      >
        {glyph && <Icon icon={glyph} className={CHECK_TONE[checks!]} />}
        <span className="truncate">{p.label}</span>
        {words && <span className="sr-only">{` (${words})`}</span>}
      </a>
    </li>
  );
}

/** The session's pull requests, one chip each; past three, the rest behind "+N more". */
export function PrList({ x, t }: { x: SessionView; t: SessionsCopy }) {
  const [all, setAll] = useState(false);
  const prs = prsOf(x);
  if (!prs.length) {
    return null;
  }
  const shown = all ? prs : prs.slice(0, PR_SHOWN);
  return (
    <ul className="mt-1 flex flex-wrap gap-1 font-mono text-label" data-testid="session-prs">
      {shown.map(p => (
        <PrChip key={p.url} p={p} t={t} />
      ))}
      {prs.length > PR_SHOWN && (
        <li>
          <button type="button" className="px-1 text-muted-foreground underline" onClick={() => setAll(a => !a)} aria-expanded={all}>
            {all ? t.fewerPrs : fill(t.morePrs, { n: prs.length - PR_SHOWN })}
          </button>
        </li>
      )}
    </ul>
  );
}
