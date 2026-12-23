// The session view's one seam (Spanwire/web #15, #16): the view is an ACP client of one session. It reads the session's history with
// `load`, hears what comes live through `sessionUpdate`, is asked for permission through `requestPermission`, and prompts, cancels and
// sets the mode on the agent. The view knows ACP's messages and nothing of how they travel.
//
// Today the connection is an adapter over the page's SessionSource: /api/v1 for the history and the actions, /api/live/session for what
// the station relays, and the session's state for the permission prompts it waits on. Once the hub's /api/live/acp and its ticket are
// merged (Spanwire/spanwire#402, #408), `connectSession` becomes a ClientSideConnection over that WebSocket ("acp" and
// "spanwire-ticket.<t>" as subprotocols), with `<station id>~<session id>` as the ACP session id, built only there; the view stays as it is.
// What ACP doesn't carry stays on /api/live/session without its `acp` event (ADR 0079): the session's state with its questions (`state`)
// and who answered a request (`taken`). Control (reload, stop, take over) stays on /api/v1.
import type { PermissionOption, RequestPermissionRequest, RequestPermissionResponse, SessionNotification, SessionUpdate } from "@agentclientprotocol/sdk";
import type { StreamState } from "@/client/hub";
import type { OpenRequest } from "@/client/types";
import type { Done } from "../../run-as";
import type { Relayed, SessionSource, State } from "./session-source";

/** What the view is to the connection: ACP's client, plus the session's state for the control room around the conversation. */
export type SessionClient = {
  /** An update that came live, after the history `load(null)` answered. */
  sessionUpdate: (n: SessionNotification) => void;
  /** A permission prompt the session waits on; `signal` aborts when it no longer does (answered elsewhere, or gone). */
  requestPermission: (r: RequestPermissionRequest, signal: AbortSignal) => Promise<RequestPermissionResponse>;
  /** The session's state and the questions it waits on, as the hub sends them. */
  state: (s: State) => void;
  /** How the live part goes: connecting, live or lost. */
  live: (s: StreamState) => void;
  /** The history has to be read again (the relay skipped messages it could not get back): the view calls `load(null)` once more. */
  reset: () => void;
  /** How sending the person's answer to a permission prompt went: taken by the session, or refused with its error. */
  answered: (r: Done<unknown>) => void;
  /** A request the session waited on was answered, here or on another client, by whom (null: the hub doesn't know); the first answer wins. */
  taken: (request: string, by: string | null) => void;
};

/** One page of the history: its updates, oldest first, and the cursor of the page before it (null: this is the start). */
export type HistoryLoad = { updates: SessionNotification[]; before: string | null };

/** What the view asks of the session. */
export type SessionAgent = {
  /** The newest page of the history (null), or the page before `before`; the newest one also starts what comes live after it. */
  load: (before: string | null) => Promise<Done<HistoryLoad>>;
  prompt: (text: string) => Promise<Done<unknown>>;
  cancel: () => Promise<Done<unknown>>;
  setMode: (mode: string) => Promise<Done<unknown>>;
};

/** A connection to one session: its agent, and `close`, which stops following it and withdraws what it still asks. */
export type SessionConnection = { agent: SessionAgent; close: () => void };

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
const openPermissions = (requests: OpenRequest[]) => new Map(requests.filter(q => q.kind === "permission" && !q.answeredBy).map(q => [String(q.id), q]));

type Ctx = { source: SessionSource; sessionId: string; client: SessionClient };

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
    unfollow = source.follow(after, { state: onState, message, answered: onAnswered, reload: () => client.reset() }, client.live);
  };
  const stop = () => {
    unfollow?.();
    unfollow = null;
  };
  return { follow, stop };
}

/** The session over `source`, for `client`: reading the newest page (again) follows the live part after its seq. */
export function connectSession(source: SessionSource, sessionId: string, client: SessionClient): SessionConnection {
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
    return { ok: true, value: { updates, before: r.value.page.before } };
  };
  const agent: SessionAgent = { load, prompt: text => source.prompt(text), cancel: () => source.cancel(), setMode: mode => source.mode(mode) };
  return {
    agent,
    close: () => {
      live.stop();
      asks.close();
    },
  };
}
