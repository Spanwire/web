// The side panels of a driven session's page (#222): the plan and its subagents; on a narrow screen they come first, over the
// conversation, so the composer stays the last thing on the page as in the Claude app (#284). Mode and model are in the composer's + menu, the context in the header (SessionControls).
import type { DrivenView } from "@/client/types";
import { Badge } from "@/components/ui/badge";
import { CARD } from "../../session-text";
import type { SessionCopy } from "./copy";
import type { Timeline } from "./timeline";

const word = (t: SessionCopy, key: string, fallback: string) => (t as Record<string, string>)[key] ?? fallback;

/** The subagents the stream told of, or else the ones the snapshot reports. */
function subagentsOf(timeline: Timeline, session: DrivenView) {
  if (timeline.subagents.length) {
    return timeline.subagents;
  }
  return session.subagents.map(s => ({ id: s.id, name: s.name, description: "", state: s.status, activity: "" }));
}

/** The plan, when the session has one. */
function PlanCard({ timeline, t }: { timeline: Timeline; t: SessionCopy }) {
  if (!timeline.plan.length) {
    return null;
  }
  return (
    <section aria-labelledby="plan-h" className={`${CARD} grid gap-2 px-4 py-3`}>
      <h2 id="plan-h" className="text-data font-semibold">
        {t.plan}
      </h2>
      <ol className="grid gap-1 text-sm" data-testid="plan">
        {timeline.plan.map((p, i) => (
          <li key={i} data-status={p.status} className={p.status === "completed" ? "text-muted-foreground line-through" : ""}>
            {p.content} <span className="tabular-nums text-label text-muted-foreground">{`(${word(t, `plan_${p.status}`, p.status)})`}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The subagents, when the session started any. */
function SubagentsCard({ timeline, session, t }: { timeline: Timeline; session: DrivenView; t: SessionCopy }) {
  const subagents = subagentsOf(timeline, session);
  if (!subagents.length) {
    return null;
  }
  return (
    <section aria-labelledby="subagents-h" className={`${CARD} grid gap-2 px-4 py-3`}>
      <h2 id="subagents-h" className="text-data font-semibold">
        {t.subagents}
      </h2>
      <ul className="grid gap-2 text-sm" data-testid="subagents">
        {subagents.map(s => (
          <li key={s.id} className="grid gap-0.5">
            <span className="flex items-baseline gap-2">
              <span className="font-medium">{s.name}</span>
              <Badge variant={s.state === "requires_action" ? "warning" : "neutral"}>{word(t, `subagent_${s.state}`, s.state)}</Badge>
            </span>
            {(s.activity || s.description) && <span className="text-label text-muted-foreground break-words">{s.activity || s.description}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Beside the conversation: the plan and the subagents, when the session has any. */
export function SessionPanels({ session, timeline, t }: { session: DrivenView; timeline: Timeline; t: SessionCopy }) {
  if (!timeline.plan.length && !subagentsOf(timeline, session).length) {
    return null;
  }
  return (
    <aside className="grid min-w-0 content-start gap-4 max-lg:order-first" data-testid="session-panels">
      <PlanCard timeline={timeline} t={t} />
      <SubagentsCard timeline={timeline} session={session} t={t} />
    </aside>
  );
}
