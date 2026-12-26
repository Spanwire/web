// A hub session's connection (session-connection.ts): an ACP client of the hub's /api/live/acp, the endpoint Zed uses (ADR 0079). Every
// connect opens a new socket, loads the session with `session/load` and reads older pages from /api/v1. What ACP doesn't carry stays on
// /api/live/session: the session's state with its questions, and who answered a request.
import { client as acpClient, PROTOCOL_VERSION, type ClientContext, type LoadSessionResponse, type SessionNotification } from "@agentclientprotocol/sdk";
import { openAcpStream, TicketRefused } from "@/client/acp-socket";
import { call, follow } from "@/client/hub";
import { done, type Done } from "../../run-as";
import { Link } from "./acp-link";
import { PermissionAsks } from "./acp-permissions";
import { isAnsweredNote, META_BEFORE, META_LIMIT, META_TURN_END, missingFrom, updateOf } from "./acp-updates";
import type { PromptBlock } from "./prompt";
import { promptUpdates, type HistoryLoad, type SessionClient, type SessionConnection, type State } from "./session-connection";

/** How many history entries the newest page asks for. */
const PAGE = 50;
/** JSON-RPC's "resource not found": the session is none the person may drive. */
const NOT_FOUND = -32002;

/** Where the session is: its station's id and its own. */
export type Where = { station: string; session: string };

type Ctx = {
  at: Where;
  /** The session's ACP id, made only here. */
  id: string;
  client: SessionClient;
  asks: PermissionAsks;
  /** Where the updates of a load in progress are kept. */
  loading: SessionNotification[] | null;
  /** The prompts sent and not yet answered. */
  pending: Set<{ prompt: PromptBlock[] }>;
  /** The prompts whose connection broke before their answer. */
  doubtful: PromptBlock[][];
};

function errorText(ctx: Ctx, e: unknown) {
  if (e instanceof TicketRefused) {
    return ctx.client.words.hubRefused(e.status);
  }
  return e instanceof Error ? e.message : String(e);
}
const codeOf = (e: unknown) => (e as { code?: unknown }).code;

/** The client side of the endpoint: what it asks and tells. */
function appOf(ctx: Ctx, restart: () => void) {
  return acpClient({ name: "spanwire-web" })
    .onRequest("session/request_permission", c => ctx.asks.ask(c.params, c.signal))
    .onNotification("session/update", c => {
      const { sessionId, update } = c.params;
      if (sessionId !== ctx.id || isAnsweredNote(update)) {
        return;
      }
      const n = updateOf(ctx.at.session, update, c.params._meta);
      if (ctx.loading) {
        ctx.loading.push(n);
      } else {
        ctx.client.sessionUpdate(n);
      }
    })
    .onNotification(
      "_spanwire.app/reload",
      (p: unknown) => p as { sessionId: string },
      c => {
        // A new connection's load starts from a clean boundary: nothing still on its way here is doubled.
        if (c.params.sessionId === ctx.id) {
          restart();
        }
      },
    );
}

/** Opens a connection and says who connects: a client that shows the hub's notices. */
async function dial(ctx: Ctx, restart: () => void) {
  const conn = appOf(ctx, restart).connect(await openAcpStream());
  const clientCapabilities = { session: { notices: {} } };
  await conn.agent.request("initialize", { protocolVersion: PROTOCOL_VERSION, clientCapabilities });
  return conn;
}

/** One `session/load`: the updates it replays, and the cursor of the older ones. */
async function loadOn(ctx: Ctx, agent: ClientContext): Promise<HistoryLoad> {
  const updates: SessionNotification[] = [];
  ctx.loading = updates;
  try {
    const r: LoadSessionResponse = await agent.request("session/load", { sessionId: ctx.id, cwd: "/", mcpServers: [], _meta: { [META_LIMIT]: PAGE } });
    const before = (r._meta?.[META_BEFORE] as string | null | undefined) ?? null;
    const unconfirmed = missingFrom(ctx.doubtful.splice(0), updates, before);
    return { updates, before, unconfirmed };
  } finally {
    ctx.loading = null;
  }
}

/** The newest page, loaded on whichever connection lasts long enough. */
async function loadNewest(ctx: Ctx, link: Link): Promise<Done<HistoryLoad>> {
  for (;;) {
    let agent: ClientContext | null = null;
    try {
      agent = await link.ready();
      return { ok: true, value: await loadOn(ctx, agent) };
    } catch (e) {
      if (!agent || link.now() === agent) {
        return { ok: false, error: errorText(ctx, e) };
      }
    }
  }
}

/** A page of older history, from /api/v1. */
async function loadBefore(ctx: Ctx, before: string): Promise<Done<HistoryLoad>> {
  const { station, session } = ctx.at;
  return done(call("readSession", { params: { session }, query: { station, before } }), r => ({
    updates: r.page.entries.map(e => updateOf(session, e.update, (e as { _meta?: unknown })._meta)),
    before: r.page.before,
    unconfirmed: [],
  }));
}

const offline = (ctx: Ctx): Done<never> => ({ ok: false, error: ctx.client.words.offline });

/** Sends the prompt, shows it, and hears how the agent answers it: the answer comes at the turn's end. */
function sendPrompt(ctx: Ctx, link: Link, prompt: PromptBlock[]): Done<unknown> {
  const agent = link.now();
  if (!agent) {
    return offline(ctx);
  }
  const sent = { prompt };
  ctx.pending.add(sent);
  agent.request("session/prompt", { sessionId: ctx.id, prompt }).then(
    () => ctx.pending.delete(sent),
    (e: unknown) => {
      // A connection that broke says nothing about the prompt: the next load does.
      if (link.now() !== agent) {
        return;
      }
      ctx.pending.delete(sent);
      if ((e as { data?: Record<string, unknown> }).data?.[META_TURN_END]) {
        link.restart();
      } else {
        ctx.client.refused(errorText(ctx, e));
      }
    },
  );
  // The hub doesn't send a client its own prompt back.
  promptUpdates(prompt).forEach(update => ctx.client.sessionUpdate({ sessionId: ctx.at.session, update }));
  return { ok: true, value: undefined };
}

/** Sends one thing over the connection, as Done. */
async function send(ctx: Ctx, link: Link, what: (agent: ClientContext) => Promise<unknown>): Promise<Done<unknown>> {
  const agent = link.now();
  if (!agent) {
    return offline(ctx);
  }
  try {
    return { ok: true, value: await what(agent) };
  } catch (e) {
    return { ok: false, error: errorText(ctx, e) };
  }
}

/** The connection, kept: it loads again after a reconnect, and gives up when the hub refuses the person or the session. */
function linkOf(ctx: Ctx) {
  let loaded = false;
  const link: Link = new Link(() => dial(ctx, () => link.restart()), {
    live: ctx.client.live,
    up: again => again && loaded && ctx.client.reset(),
    down: () => {
      ctx.asks.close();
      ctx.doubtful.push(...[...ctx.pending].map(p => p.prompt));
      ctx.pending.clear();
    },
    final: e => (e instanceof TicketRefused && e.final) || codeOf(e) === NOT_FOUND,
  });
  return { link, loaded: () => (loaded = true) };
}

/** Follows the session's state, and who answered what it waited on; a station back after a failed load is read again. */
function followState(ctx: Ctx, failed: () => boolean) {
  let online = true;
  return follow(
    "/api/live/session",
    {
      session: s => {
        const state = s as State;
        ctx.client.state(state);
        ctx.asks.state(state.requests);
        if (state.session.stationOnline && !online && failed()) {
          ctx.client.reset();
        }
        online = state.session.stationOnline;
      },
      answered: a => {
        ctx.asks.answered(String(a.requestId));
        ctx.client.taken(String(a.requestId), a.answeredBy);
      },
    },
    ctx.at,
    s => s === "lost" && ctx.client.live("lost"),
  );
}

/** The session on the hub, for `client`. */
export function connectSession(at: Where, client: SessionClient): SessionConnection {
  const ctx: Ctx = { at, id: `${at.station}~${at.session}`, client, asks: new PermissionAsks(client), loading: null, pending: new Set(), doubtful: [] };
  const { link, loaded } = linkOf(ctx);
  let newest: Promise<Done<HistoryLoad>> | null = null;
  let failed = false;
  let closed = false;
  const unfollow = followState(ctx, () => failed);
  const load = (before: string | null) => {
    if (before !== null) {
      return loadBefore(ctx, before);
    }
    newest ??= loadNewest(ctx, link).then(r => {
      // A view that left is told nothing, so it says no failure of its own leaving.
      if (closed) {
        return new Promise<never>(() => {});
      }
      newest = null;
      failed = !r.ok;
      if (r.ok) {
        loaded();
      }
      return r;
    });
    return newest;
  };
  return {
    agent: {
      load,
      prompt: async prompt => sendPrompt(ctx, link, prompt),
      cancel: () => send(ctx, link, a => a.notify("session/cancel", { sessionId: ctx.id })),
      setMode: modeId => send(ctx, link, a => a.request("session/set_mode", { sessionId: ctx.id, modeId })),
    },
    close: () => {
      closed = true;
      unfollow();
      ctx.asks.close();
      link.close();
    },
  };
}
