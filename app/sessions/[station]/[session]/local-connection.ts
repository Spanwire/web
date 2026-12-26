// A local session's connection (session-connection.ts): the adapter from this machine's local door (local-source.ts) to the view's ACP
// seam. The door has no ACP endpoint: history and actions are requests to it, the station's ACP messages come as it relays them, and the
// permission prompts are the ones the session's state lists.
import type { PermissionOption, RequestPermissionRequest, RequestPermissionResponse, SessionNotification, SessionUpdate } from "@agentclientprotocol/sdk";
import type { OpenRequest } from "@/client/types";
import type { Done } from "../../run-as";
import type { LocalSource, Relayed } from "./local-source";
import { isOpenPermission, type HistoryLoad, type SessionAgent, type SessionClient, type SessionConnection, type State } from "./session-connection";

/** A relayed message as an ACP notification, when it is a `session/update` with an update in it. */
export function notificationOf(message: Relayed, sessionId: string): SessionNotification | null {
  if (message.method !== "session/update") {
    return null;
  }
  const p = message.params as { sessionId?: string; update?: { sessionUpdate?: unknown } } | undefined;
  if (!p?.update || typeof p.update.sessionUpdate !== "string") {
    return null;
  }
  return { sessionId: p.sessionId ?? sessionId, update: p.update as SessionUpdate };
}

/** A permission prompt from the session's state, as ACP's request; its tool call when the station said which. */
export function permissionOf(q: OpenRequest, sessionId: string): RequestPermissionRequest {
  const call = (q.toolCall ?? {}) as { toolCallId?: unknown };
  const toolCallId = typeof call.toolCallId === "string" ? call.toolCallId : `request-${q.id}`;
  return {
    sessionId,
    toolCall: { ...(q.toolCall as object | undefined), toolCallId, title: q.title },
    options: (q.options ?? []) as PermissionOption[],
    _meta: { spanwire: { request: String(q.id) } },
  };
}

/** The permission prompts still to be answered, by their request id. */
const openPermissions = (requests: OpenRequest[]) => new Map(requests.filter(isOpenPermission).map(q => [String(q.id), q]));

type Ctx = { source: LocalSource; sessionId: string; client: SessionClient };

/**
 * Asks the client for one permission prompt and sends the option it picks to the session, unless the ask was withdrawn meanwhile. Once the
 * session took or refused the answer, the ask's signal aborts, so the client stops showing it as being sent. When the session refuses the
 * answer, `again` asks once more, so the prompt doesn't go while the session still waits on it.
 */
function askOne({ source, sessionId, client }: Ctx, id: string, q: OpenRequest, again: (id: string) => void): AbortController {
  const stop = new AbortController();
  const answer = async (r: RequestPermissionResponse) => {
    if (stop.signal.aborted || r.outcome.outcome !== "selected") {
      return;
    }
    const sent = await source.answer({ request: id, option: r.outcome.optionId });
    client.answered(sent);
    const waiting = !stop.signal.aborted;
    stop.abort();
    if (!sent.ok && waiting) {
      again(id);
    }
  };
  client.requestPermission(permissionOf(q, sessionId), stop.signal).then(answer, () => {});
  return stop;
}

/**
 * Asks the client for each permission prompt the state newly lists, and aborts the ask for one that was answered (here or on another
 * client: the first answer wins, ADR 0055) or that the state no longer lists, as the session went on without it.
 */
function permissions(ctx: Ctx) {
  const asked = new Map<string, AbortController>();
  let open = new Map<string, OpenRequest>();
  const ask = (id: string, q: OpenRequest) => asked.set(id, askOne(ctx, id, q, again));
  const again = (id: string) => {
    asked.delete(id);
    const q = open.get(id);
    if (q) {
      ask(id, q);
    }
  };
  const done = new Set<string>();
  const sync = (requests: OpenRequest[]) => {
    open = openPermissions(requests);
    done.forEach(id => open.delete(id));
    for (const [id, stop] of asked) {
      if (!open.has(id)) {
        stop.abort();
        asked.delete(id);
      }
    }
    for (const [id, q] of open) {
      if (!asked.has(id)) {
        ask(id, q);
      }
    }
  };
  /** The request was answered (ADR 0055): its ask is withdrawn, and a state sent before the answer doesn't ask it again. */
  const withdraw = (id: string) => {
    done.add(id);
    open.delete(id);
    asked.get(id)?.abort();
    asked.delete(id);
  };
  const close = () => {
    asked.forEach(stop => stop.abort());
    asked.clear();
    open = new Map();
  };
  return { sync, withdraw, close };
}

/**
 * Follows what the source relays after a seq, telling the client: each relayed message once, in seq order; one at or before the last seq
 * taken is one the view has already, so nothing is doubled across a reconnect. Following again stops the follow before.
 */
function follower(ctx: Ctx, onState: (s: State) => void, onAnswered: (request: string, by: string | null) => void) {
  const { source, sessionId, client } = ctx;
  let unfollow: (() => void) | null = null;
  let last = -1;
  const message = (seq: number, m: Relayed) => {
    if (seq <= last) {
      return;
    }
    last = seq;
    const n = notificationOf(m, sessionId);
    if (n) {
      client.sessionUpdate(n);
    }
  };
  const follow = (after: number) => {
    unfollow?.();
    last = after;
    unfollow = source.follow(after, { state: onState, message, answered: onAnswered, reload: () => client.reset(), refused: client.refused }, client.live);
  };
  const stop = () => {
    unfollow?.();
    unfollow = null;
  };
  return { follow, stop };
}

/** The session over its door, for `client`: reading the newest page (again) follows the live part after its seq. */
export function connectLocal(source: LocalSource, sessionId: string, client: SessionClient): SessionConnection {
  const ctx = { source, sessionId, client };
  const asks = permissions(ctx);
  const live = follower(
    ctx,
    s => {
      client.state(s);
      asks.sync(s.requests);
    },
    (request, by) => {
      asks.withdraw(request);
      client.taken(request, by);
    },
  );
  const load = async (before: string | null): Promise<Done<HistoryLoad>> => {
    const r = await source.history(before);
    if (!r.ok) {
      return r;
    }
    if (before === null) {
      live.follow(r.value.seq);
    }
    const updates = r.value.page.entries.map(e => ({ sessionId, update: e.update as SessionUpdate }));
    return { ok: true, value: { updates, before: r.value.page.before, unconfirmed: [] } };
  };
  const agent: SessionAgent = { load, prompt: prompt => source.prompt(prompt), cancel: () => source.cancel(), setMode: mode => source.mode(mode) };
  return {
    agent,
    close: () => {
      live.stop();
      asks.close();
    },
  };
}
