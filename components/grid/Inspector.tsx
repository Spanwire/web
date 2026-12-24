// The inspector: the selected agent's status and kind, owner, company, station, token, workspaces and last call, its messages per minute
// over the last half hour as a line, and the actions (write to it as yourself; for one's own agents rotate and revoke the token).
import type { Stamp } from "next-app-kit/display";
import { useDates } from "next-app-kit-ui";
import { useState } from "react";
import type { GridAgent } from "@/client/types";
import { ActionForm, type FormAction } from "@/components/ActionForm";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon, MARK_ICONS } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { GridCopy } from "./WorkspaceParts";

/** One of the person's own agents, with what only its owner sees: its token's prefix, its workspaces and its session. */
export type OwnAgent = { id: string; token: string | null; workspaces: string[]; session: string | null };
/** The server actions the inspector calls: write to the agent, rotate or revoke its token. */
export type InspectorActions = { send: FormAction; rotate: FormAction; revoke: FormAction };

const STATUS_BADGE = { live: "success", idle: "neutral", offline: "neutral", person: "outline" } as const;
const LABEL = "pb-1.5 tabular-nums text-label font-medium tracking-[0.08em] text-faint uppercase";

/** The agent's messages per minute as a line; screen readers get the summary in words instead. */
function Spark({ values, title }: { values: number[]; title: string }) {
  const width = 288;
  const height = 54;
  const max = Math.max(1, ...values);
  const points = values
    .map((v, i) => `${((i / Math.max(1, values.length - 1)) * width).toFixed(1)},${(height - 4 - (v / max) * (height - 12)).toFixed(1)}`)
    .join(" ");
  return (
    <div className="h-14 rounded-md border border-border bg-background">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="block size-full" aria-hidden="true">
        <polyline points={points} fill="none" stroke="var(--signal)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="sr-only">{title}</span>
    </div>
  );
}

/** What the token row says: none for a person, the prefix for one's own agent, that it isn't ours to see otherwise. */
function tokenText(agent: GridAgent, own: OwnAgent | null, t: GridCopy): string {
  if (agent.status === "person") {
    return t.noToken;
  }
  return own ? (own.token ?? t.noToken) : t.tokenOfOther;
}

/** The facts about the agent, as label and value. */
function factsOf(agent: GridAgent, own: OwnAgent | null, org: string, workspace: string, t: GridCopy, stamp: Stamp): [string, string][] {
  const facts: [string, string][] = [[t.owner, agent.person]];
  // The organization the workspace belongs to; an agent from another company belongs to one we can't see, so the row is left out.
  if (!agent.otherCompany) {
    facts.push([t.company, org]);
  }
  if (own) {
    facts.push([t.station, own.session ?? t.noStation]);
  }
  facts.push([t.token, tokenText(agent, own, t)], [t.inWorkspaces, own?.workspaces.join(", ") || workspace]);
  facts.push([t.lastSeen, agent.lastSeenAt ? stamp(agent.lastSeenAt) : t.never]);
  return facts;
}

/** The agent's name, status, waiting and delivered messages, kind and company mark. */
function AgentHead({ agent, t }: { agent: GridAgent; t: GridCopy }) {
  return (
    <div>
      <p className={LABEL}>{t.inspectorLabel}</p>
      <h2 className="tabular-nums text-base leading-tight font-semibold break-all">{agent.name}</h2>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Badge variant={STATUS_BADGE[agent.status]} dot>
          {t[`status_${agent.status}`]}
        </Badge>
        {agent.waiting > 0 && (
          <Badge variant="warning" dot>
            {fill(t.waitingN, { n: agent.waiting })}
          </Badge>
        )}
        {agent.delivered > 0 && (
          <Badge variant="success" dot>
            {fill(t.deliveredN, { n: agent.delivered })}
          </Badge>
        )}
        <Badge variant="outline">{agent.status === "person" ? t.kindPerson : agent.kind}</Badge>
        {agent.otherCompany && (
          <Badge variant="warning">
            <Icon icon={MARK_ICONS.otherCompany} />
            {t.otherCompany}
          </Badge>
        )}
      </div>
    </div>
  );
}

/** The facts as a two-column list. */
function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 tabular-nums text-label leading-[1.9]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-faint">{k}</dt>
          <dd className="truncate" title={v}>
            {v}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Rotating and revoking the token of one's own agent, each asked twice. */
function TokenActions({ agentId, hasToken, actions, t }: { agentId: string; hasToken: boolean; actions: InspectorActions; t: GridCopy }) {
  const shared = { failed: t.failed, cancel: t.cancel, className: "flex flex-wrap items-baseline gap-2" };
  return (
    <div className="col-span-2 grid gap-2">
      <ActionForm action={actions.rotate} submit={t.rotate} icon="rotate" confirm={t.rotateConfirm} secretNote={t.tokenOnce} {...shared}>
        <input type="hidden" name="agentId" value={agentId} />
      </ActionForm>
      {hasToken && (
        <ActionForm action={actions.revoke} submit={t.revoke} icon="revoke" confirm={t.revokeConfirm} danger {...shared}>
          <input type="hidden" name="agentId" value={agentId} />
          <input type="hidden" name="done" value={t.revoked} />
        </ActionForm>
      )}
    </div>
  );
}

type WriteProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agent: string;
  workspace: string;
  workspaceId: string;
  send: FormAction;
  t: GridCopy;
};

/** The dialog for writing to the agent as oneself. */
function WriteDialog({ open, onOpenChange, agent, workspace, workspaceId, send, t }: WriteProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t.close}>
        <DialogHeader>
          <DialogTitle>{fill(t.messageTitle, { name: agent })}</DialogTitle>
          <DialogDescription>{workspace}</DialogDescription>
        </DialogHeader>
        <ActionForm action={send} submit={t.send} icon="send" failed={t.failed} className="grid gap-3">
          <input type="hidden" name="to" value={agent} />
          <input type="hidden" name="workspace" value={workspaceId} />
          <input type="hidden" name="sent" value={t.sentIn} />
          <Label>
            {t.messageText}
            <Textarea name="text" required rows={4} maxLength={20000} />
          </Label>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

/** What the inspector shows about the workspace and the person looking. */
export type InspectorProps = {
  agent: GridAgent | null;
  workspace: string;
  workspaceId: string;
  org: string;
  own: OwnAgent | null;
  actions: InspectorActions;
  activityMinutes: number;
  t: GridCopy;
};

/** The selected agent: its facts, its activity and what one may do with it; its messages are in the live log beside it. */
export function Inspector({ agent, workspace, workspaceId, org, own, actions, activityMinutes, t }: InspectorProps) {
  const [writing, setWriting] = useState(false);
  const stamp = useDates("long");
  if (!agent) {
    return <p className="text-data text-muted-foreground">{t.noSelection}</p>;
  }
  const total = agent.activity.reduce((a, b) => a + b, 0);
  return (
    <div className="flex flex-col gap-4" data-testid="inspector">
      <AgentHead agent={agent} t={t} />
      <Facts rows={factsOf(agent, own, org, workspace, t, stamp)} />
      <div>
        <p className={LABEL}>{fill(t.activityTitle, { n: activityMinutes })}</p>
        <Spark values={agent.activity} title={fill(t.activitySummary, { n: total, m: activityMinutes })} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        {agent.status !== "person" && (
          <Button className="col-span-2" onClick={() => setWriting(true)}>
            <Icon icon={ACTION_ICONS.send} />
            {t.messageAsYou}
          </Button>
        )}
        {own && agent.status !== "person" && <TokenActions agentId={agent.id} hasToken={!!own.token} actions={actions} t={t} />}
      </div>
      <WriteDialog open={writing} onOpenChange={setWriting} agent={agent.name} workspace={workspace} workspaceId={workspaceId} send={actions.send} t={t} />
    </div>
  );
}
