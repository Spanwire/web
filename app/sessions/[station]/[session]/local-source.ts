// A session of one of this machine's stations as a SessionSource (#320, ADR 0065): read and steered over the station's local door through
// Spanwire's app (window.spanwireNative.request, "spanwire:acp", "spanwire:local"), never through the hub. It sends the station the ACP
// messages the hub would relay for the same action (Spanwire's backend/domain/drive.ts), and notes the requests the session waits on from
// what it relays, as the hub does; the station checks every answer itself.
import type { DoorStation } from "@/client/local";
import type { DrivenView, HistoryPage, OpenRequest, PermissionOption } from "@/client/types";
import type { Done } from "../../run-as";
import type { StreamState } from "@/client/hub";
import { connectLocal } from "./local-connection";
import type { PromptBlock } from "./prompt";
import type { State } from "./session-connection";
import type { Answering, SessionSource } from "./session-source";

/** A relayed ACP message, as the station sent it. */
export type Relayed = { id?: unknown; method?: string; params?: unknown; result?: unknown; error?: { message?: string } };

/**
 * What the live part tells: the state, each relayed message with its seq, each answer to a request the session waited on with who gave it
 * (null when unknown), `reload` when the history must be read again, and a prompt's refusal.
 */
export type SessionEvents = {
  state: (s: State) => void;
  message: (seq: number, message: Relayed) => void;
  answered: (request: string, by: string | null) => void;
  reload: () => void;
  refused: (error: string) => void;
};

/** A local session: a SessionSource that also carries the conversation, as its connection takes it. */
export type LocalSource = SessionSource & {
  /** A page of the history before `before` (null: the newest), and the seq the live part goes on after. */
  history: (before: string | null) => Promise<Done<{ page: HistoryPage; seq: number }>>;
  prompt: (prompt: PromptBlock[]) => Promise<Done<unknown>>;
  /** Cancels the session's turn. */
  cancel: () => Promise<Done<unknown>>;
  /** Switches its permission mode. */
  mode: (mode: string) => Promise<Done<unknown>>;
  /** Follows what comes live after `after` (null: from now), telling `live` how the connection goes, until the returned function is called. */
  follow: (after: number | null, on: SessionEvents, live: (s: StreamState) => void) => () => void;
};

/** A door's response frame, as the bridge resolves it. */
type Frame = { ok?: boolean; result?: unknown; error?: string };
/** A batch the station relays, as the bridge tells it on "spanwire:acp". */
type Batch = { station: string; messages: { sessionId: string; seq: number; message: Relayed }[] };
/** A relayed message that may ask the person something. */
type Asking = Relayed & {
  id?: string | number;
  params?: { toolCall?: { title?: string }; options?: PermissionOption[]; message?: string; requestedSchema?: unknown };
};

/** The app's bridge, as the source uses it: the stations, one request to a door, and what it tells on window. */
export type Bridge = {
  stations: () => Record<string, DoorStation>;
  request: (station: string, action: string, args: Record<string, unknown>) => Promise<Frame>;
  listen: (event: "spanwire:local" | "spanwire:acp", on: (detail: unknown) => void) => () => void;
};

/** How many history entries one page asks for, as the hub does. */
const HISTORY_LIMIT = 50;

/** The bridge Spanwire's app puts on window; in a browser every request is refused. */
export function windowBridge(): Bridge {
  const native = () => (typeof window === "undefined" ? undefined : window.spanwireNative);
  return {
    stations: () => native()?.stations ?? {},
    request: (station, action, args) => native()?.request?.(station, action, args) ?? Promise.resolve({ ok: false, error: "only in Spanwire's app" }),
    listen: (event, on) => {
      const heard = (e: Event) => on((e as CustomEvent).detail);
      window.addEventListener(event, heard);
      return () => window.removeEventListener(event, heard);
    },
  };
}

/** One request to the station's door, as Done. */
export async function ask<T>(bridge: Bridge, station: string, action: string, args: Record<string, unknown>, map: (r: unknown) => T): Promise<Done<T>> {
  try {
    const f = await bridge.request(station, action, args);
    return f.ok ? { ok: true, value: map(f.result) } : { ok: false, error: f.error ?? `the station refused ${action}` };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

/** The session as the page shows it: as its door reports it, with the station's part the hub would add (its name stands for its id). */
export function localView(station: string, door: DoorStation | undefined, sessionId: string): DrivenView | null {
  const session = door?.sessions?.find(s => s.sessionId === sessionId);
  if (!session) {
    return null;
  }
  const defaults = {
    activity: null,
    title: null,
    continuedAs: null,
    requests: [],
    modes: [],
    clones: [],
    subagents: [],
    usage: null,
    lastSeq: 0,
    promptCapabilities: { image: false },
  };
  // The station enforces its own limits; the page offers no bypass it may refuse, and leaves slash commands to it.
  const onStation = { station, stationId: station, stationOnline: Boolean(door?.hello) && !door?.error, allowBypass: false, allowSlashCommands: true };
  // Its label as This Mac lists it: the hub, which labels the sessions it lists (#417), never sees a session that stays on its machine.
  const label = session.name || session.shortId;
  return { ...defaults, ...session, label, ...onStation, slashCommandsOffOnMachine: false } as unknown as DrivenView;
}

/** The request a relayed message asks of the person, if it is one a person answers (as Spanwire's backend/domain/relay.ts reads it). */
function requestOf(m: Asking, at: string): OpenRequest | null {
  if (m.id === undefined || !m.method) {
    return null;
  }
  const p = m.params ?? {};
  if (m.method === "session/request_permission") {
    const options = Array.isArray(p.options) ? p.options.filter(o => o && typeof o.optionId === "string") : [];
    return { id: m.id, kind: "permission", title: String(p.toolCall?.title ?? "").slice(0, 2000), at, options, toolCall: p.toolCall } as OpenRequest;
  }
  if (m.method === "elicitation/create") {
    return { id: m.id, kind: "question", title: String(p.message ?? "").slice(0, 2000), at, schema: p.requestedSchema } as OpenRequest;
  }
  return null;
}

/** The last seq the door relayed of the session: only the local door numbers its messages (the hub numbers its own, ADR 0082). */
function lastSeqOf(v: DrivenView | null): number {
  return (v as (DrivenView & { lastSeq?: number }) | null)?.lastSeq ?? 0;
}

/** The JSON-RPC response that answers the request: the chosen option, the question's values, or its refusal. */
function responseTo(q: OpenRequest, a: Answering) {
  if (q.kind === "permission") {
    return { jsonrpc: "2.0", id: q.id, result: { outcome: { outcome: "selected", optionId: a.option } } };
  }
  if (a.option === "decline" || a.option === "cancel") {
    return { jsonrpc: "2.0", id: q.id, result: { action: a.option } };
  }
  return { jsonrpc: "2.0", id: q.id, result: { action: "accept", content: a.values ?? {} } };
}

/** The door's history page as the hub's: `before` as text, and the seq the live part goes on after (the session's last). */
function pageOf(r: unknown, lastSeq: number): { page: HistoryPage; seq: number } {
  const { entries, before, seq } = r as { entries: HistoryPage["entries"]; before: number | string | null; seq?: number };
  return { page: { entries, before: before === null || before === undefined ? null : String(before) }, seq: seq ?? lastSeq };
}

/** The requests the session waits on: what the station relayed asking, and what its door reports, without the answered ones. */
function openOf(view: DrivenView, seen: Map<string, OpenRequest>, answered: Set<string>): OpenRequest[] {
  const all = new Map(seen);
  for (const q of view.requests) {
    const key = String(q.id);
    if (!all.has(key) && !answered.has(key)) {
      all.set(key, { ...q });
    }
  }
  return [...all.values()].sort((a, b) => a.at.localeCompare(b.at));
}

/** What following a session over its door needs of the source: its door, its state, and where relayed requests are noted. */
type Following = {
  bridge: Bridge;
  station: string;
  sessionId: string;
  state: () => State | null;
  note: (m: Relayed, tell: () => void) => void;
  /** The ids of the prompts sent from here: an error answering one is the agent refusing it. */
  prompts: Set<unknown>;
};

/** Follows the session over its door: its state on every change, each relayed message, after a replay from `after` (null: its last seq). */
function followDoor({ bridge, station, sessionId, state, note, prompts }: Following, after: number | null, on: SessionEvents, live: (s: StreamState) => void) {
  let closed = false;
  const tell = () => {
    const s = state();
    if (s) {
      on.state(s);
    }
  };
  const offLocal = bridge.listen("spanwire:local", tell);
  const offAcp = bridge.listen("spanwire:acp", detail => {
    const batch = detail as Batch;
    for (const m of batch.station === station ? batch.messages.filter(x => x.sessionId === sessionId) : []) {
      note(m.message, tell);
      on.message(m.seq, m.message);
      if (m.message.error && prompts.delete(m.message.id)) {
        on.refused(m.message.error.message ?? "");
      }
    }
  });
  live("connecting");
  tell();
  // The door relays again what came after `from`; when it keeps less than that, the page reads the history again.
  const from = after ?? lastSeqOf(state()?.session ?? null);
  ask(bridge, station, "replay", { sessionId, afterSeq: from }, r => (r as { oldestSeq?: number } | null)?.oldestSeq).then(r => {
    if (closed) {
      return;
    }
    live(r.ok ? "live" : "lost");
    if (r.ok && r.value !== undefined && r.value > from + 1) {
      on.reload();
    }
  });
  return () => {
    closed = true;
    offLocal();
    offAcp();
  };
}

/** A session of this machine's station `station` (its door's name), by its id. */
export function localSession(station: string, sessionId: string, bridge: Bridge = windowBridge()): LocalSource {
  const seen = new Map<string, OpenRequest>();
  const answered = new Set<string>();
  const view = () => localView(station, bridge.stations()[station], sessionId);
  const state = (): State | null => {
    const v = view();
    return v && { session: v, requests: openOf(v, seen, answered) };
  };
  const acp = (message: Record<string, unknown>) => ask(bridge, station, "acp", { sessionId, message }, r => r);
  /** A request of Spanwire's own to the agent: its id says so (`sw-`), and the station relays the agent's response to it. */
  const own = (method: string, params: Record<string, unknown>, id = `sw-${crypto.randomUUID()}`) =>
    acp({ jsonrpc: "2.0", id, method, params: { sessionId, ...params } });
  const prompts = new Set<unknown>();
  const door = (action: string) => ask(bridge, station, action, { sessionId }, r => r);
  /** Notes what a relayed message asks, and tells the page when it is new. */
  const note = (m: Relayed, tell: () => void) => {
    const q = requestOf(m as Asking, new Date().toISOString());
    if (q && !answered.has(String(q.id))) {
      seen.set(String(q.id), { ...seen.get(String(q.id)), ...q });
      tell();
    }
  };
  const source: LocalSource = {
    connect: client => connectLocal(source, sessionId, client),
    history: before =>
      ask(bridge, station, "history", { sessionId, before: before === null ? null : Number(before), limit: HISTORY_LIMIT }, r => pageOf(r, lastSeqOf(view()))),
    prompt: prompt => {
      const id = `sw-${crypto.randomUUID()}`;
      prompts.add(id);
      return own("session/prompt", { prompt }, id);
    },
    cancel: () => acp({ jsonrpc: "2.0", method: "session/cancel", params: { sessionId } }),
    answer: async a => {
      const q = state()?.requests.find(r => String(r.id) === a.request);
      if (!q) {
        return { ok: false, error: `the request ${a.request} isn't open` };
      }
      const r = await acp(responseTo(q, a));
      if (r.ok) {
        answered.add(a.request);
        seen.delete(a.request);
      }
      return r;
    },
    mode: modeId => own("session/set_mode", { modeId }),
    reload: () => door("reload"),
    stop: () => door("stop"),
    // The door carries no remote_control: a session here is switched on its machine, as it was started.
    remoteControl: null,
    href: id => `/local/${encodeURIComponent(station)}/${encodeURIComponent(id)}`,
    follow: (after, on, live) => followDoor({ bridge, station, sessionId, state, note, prompts }, after, on, live),
  };
  return source;
}
