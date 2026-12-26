// What an agent did for its person on sessions (Spanwire #289, ADR 0110), in the agent's settings: every call, newest first and refused
// ones too, a page at a time.
import type { Stamp } from "next-app-kit/display";
import type { AgentCall } from "@/client/types";
import type { Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import Link from "@/components/Link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { callHref, callText, useCalls, type CallLog } from "./grants";

type Words = Copy["agentGrants"];
const OUTCOME_BADGE = { done: "success", refused: "destructive", pending: "neutral" } as const;

/** Which session a call was about, linking to it, and on which station; nothing for a call about none. */
function Where({ c, t }: { c: AgentCall; t: Words }) {
  const href = callHref(c);
  const station = c.station && fill(t.onStation, { station: c.station.name });
  if (!c.session) {
    return station && <span className="text-muted-foreground">{station}</span>;
  }
  return (
    <span className="min-w-0 break-words text-muted-foreground">
      {href ? (
        <Link href={href} className="underline">
          {c.session.name}
        </Link>
      ) : (
        c.session.name
      )}
      {station && ` ${station}`}
    </span>
  );
}

/** One call: what it was and how it ended, about which session, why it was refused or what was answered, and when. */
function CallRow({ c, t, stamp }: { c: AgentCall; t: Words; stamp: Stamp }) {
  return (
    <li className="grid gap-0.5 border-b border-border px-3 py-2 text-data last:border-b-0" data-testid="agent-call">
      <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="font-medium">{callText(c, t)}</span>
        <Badge variant={OUTCOME_BADGE[c.outcome]}>{t[`outcome_${c.outcome}`]}</Badge>
      </span>
      <Where c={c} t={t} />
      {c.detail && (
        <span className="break-words text-muted-foreground">{fill(c.outcome === "refused" ? t.refusedWith : t.answeredWith, { detail: c.detail })}</span>
      )}
      <time dateTime={c.createdAt} className="text-label text-faint tabular-nums">
        {stamp(c.createdAt)}
      </time>
    </li>
  );
}

type LogProps = Omit<ReturnType<typeof useCalls>, "log"> & { log: CallLog; t: Copy; stamp: Stamp };

/** The page of the log that is shown, or why there is none, with the ways to older calls and back to the newest. */
export function CallList({ log, paged, older, newest, t, stamp }: LogProps) {
  if (!log) {
    return null;
  }
  if ("error" in log) {
    return <p className="text-sm text-destructive">{`${t.failed} ${log.error}`}</p>;
  }
  const last = log.calls.at(-1);
  if (!last) {
    return <p className="text-sm text-muted-foreground">{t.agentGrants.logNone}</p>;
  }
  return (
    <>
      <ul className="grid rounded-md border border-border bg-background" aria-labelledby="calls-h">
        {log.calls.map(c => (
          <CallRow key={c.id} c={c} t={t.agentGrants} stamp={stamp} />
        ))}
      </ul>
      <div className="flex gap-3 empty:hidden">
        {paged && (
          <Button type="button" variant="ghost" onClick={newest}>
            {t.notifications.newest}
          </Button>
        )}
        {log.more && (
          <Button type="button" variant="secondary" onClick={() => older(last.id)}>
            {t.notifications.older}
          </Button>
        )}
      </div>
    </>
  );
}

/** The log of what the agent did for its person. */
export function AgentCalls({ agentId, t, stamp }: { agentId: string; t: Copy; stamp: Stamp }) {
  const calls = useCalls(agentId, t);
  return (
    <section className="grid gap-3 border-t border-border pt-3" aria-labelledby="calls-h" data-testid="agent-calls">
      <h3 id="calls-h" className="text-[0.9375rem] font-semibold">
        {t.agentGrants.logTitle}
      </h3>
      <p className="text-sm text-muted-foreground">{t.agentGrants.logIntro}</p>
      <CallList {...calls} t={t} stamp={stamp} />
    </section>
  );
}
