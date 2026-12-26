// What an agent may do for its person on sessions, and what it did (Spanwire #289, ADR 0110): the switches of its settings, each saved as
// it is changed, and the log of its calls, a page at a time, from the hub.
import { useCallback, useEffect, useState } from "react";
import { call, type Answer, type Refusal } from "@/client/hub";
import type { ListAgentCallsOk, SetAgentGrantsBody, SetAgentGrantsOk } from "@/client/hub-types";
import type { AgentCall, AgentGrants } from "@/client/types";
import type { Copy } from "@/components/copy";
import { hubRefusalText } from "@/components/failure";
import { useToast } from "@/components/shell/Toasts";

/** The switches, in the order the settings show them. */
export const GRANTS = ["start", "read", "answer", "stop"] as const;
/** One of the switches. */
export type GrantName = (typeof GRANTS)[number];

/** Whether the switch is on. */
export const isOn = (g: AgentGrants, name: GrantName): boolean => g[name] !== false && g[name] !== "off";

/** The change that turns a switch on or off; one that names sessions starts with the agent's own, the narrower choice. */
export function turned(name: GrantName, on: boolean): SetAgentGrantsBody {
  if (name === "start") {
    return { start: on };
  }
  return { [name]: on ? "own" : "off" };
}

/** Saves a change; the answer has all the agent's grants as they are now. */
const saveGrants = (agentId: string, change: SetAgentGrantsBody): Promise<Answer<SetAgentGrantsOk>> =>
  call("setAgentGrants", { params: { agentId }, body: change });

/** Saves one change; resolves with the hub's refusal, null once it is saved. */
export type GrantSaver = (change: SetAgentGrantsBody) => Promise<Refusal | null>;

/**
 * Saves an agent's grants, one change after the other in the order they were made. A change shows at once; after the last one waiting,
 * what the hub has shows, so a refused change goes back.
 */
export function grantSaver(agentId: string, first: AgentGrants, show: (g: AgentGrants) => void): GrantSaver {
  let hubs = first;
  let shown = first;
  let waiting = 0;
  let queue: Promise<unknown> = Promise.resolve();
  const send = async (change: SetAgentGrantsBody) => {
    const r = await saveGrants(agentId, change);
    if (r.ok) {
      hubs = r.value.grants;
    }
    waiting--;
    if (!waiting) {
      shown = hubs;
      show(shown);
    }
    return r.ok ? null : r;
  };
  return change => {
    waiting++;
    shown = { ...shown, ...change };
    show(shown);
    const sent = queue.then(() => send(change));
    queue = sent;
    return sent;
  };
}

/** The agent's switches as they show now, and changing them; `after` reads the page again once a change is saved. */
export function useGrants(agentId: string, first: AgentGrants, after: () => void, t: Copy) {
  const [grants, setGrants] = useState(first);
  const [save] = useState(() => grantSaver(agentId, first, setGrants));
  const say = useToast();
  const change = async (to: SetAgentGrantsBody) => {
    const refused = await save(to);
    if (refused) {
      say(false, `${t.failed} ${hubRefusalText(t, refused)}`);
      return;
    }
    say(true, t.agentGrants.saved);
    after();
  };
  return { grants, change };
}

const PAGE_SIZE = 20;

/** A page of what the agent did, newest first: the calls older than `before`, the newest without it. */
export const readCalls = (agentId: string, before?: number): Promise<Answer<ListAgentCallsOk>> =>
  call("listAgentCalls", { query: { agent: agentId, limit: PAGE_SIZE, ...(before !== undefined && { before }) } });

/** The log as it shows: null until it is read, or the hub's refusal. */
export type CallLog = { calls: AgentCall[]; more: boolean } | { error: string } | null;

/** The agent's log, a page at a time: the page shown, whether it is an older one, and going to older ones and back to the newest. */
export function useCalls(agentId: string, t: Copy) {
  const [before, setBefore] = useState<number | undefined>(undefined);
  const [log, setLog] = useState<CallLog>(null);
  useEffect(() => {
    let live = true;
    void readCalls(agentId, before).then(r => live && setLog(r.ok ? r.value : { error: hubRefusalText(t, r) }));
    return () => {
      live = false;
    };
  }, [agentId, before, t]);
  const older = useCallback((id: number) => setBefore(id), []);
  const newest = useCallback(() => setBefore(undefined), []);
  return { log, paged: before !== undefined, older, newest };
}

/** Where a call's session is: its page; null when the call was about none, or its station is gone. */
export const callHref = (c: Pick<AgentCall, "station" | "session">): string | null =>
  c.station?.id && c.session ? `/sessions/${encodeURIComponent(c.station.id)}/${encodeURIComponent(c.session.id)}` : null;

/** What a call was, in the reader's language; a tool this copy doesn't know yet by its name. */
export const callText = (c: Pick<AgentCall, "tool">, t: Copy["agentGrants"]): string => (t.tools as Record<string, string>)[c.tool] ?? c.tool;
