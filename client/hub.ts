// The UI's one way to the hub (ADR 0073, #316): `request` and `stream`, over one of two transports. In a browser, same-origin fetch and
// EventSource with the session cookie, and on /api/v1 the page header (ADR 0070), so no token reaches JavaScript. In the app,
// window.spanwireNative.hub (Spanwire/native, #318), which holds the person's token. `call` and `follow` add the types the hub's
// descriptions give (hub-types.ts). Only .ts files import this: components get data and callbacks from their page's hook.
import { OPERATIONS, type Operations, type Streams } from "./hub-types";
import type { DoorStation } from "./local";

/** What the hub answered: its status and its JSON body (undefined when there was none). */
export type Reply = { status: number; body: unknown };
/** A stream's events as they arrive: the event's name and its data, parsed. */
export type OnEvent = (event: string, data: unknown) => void;
/** A stream's connection: connecting (again, after a drop), live, or lost for good. */
export type StreamState = "connecting" | "live" | "lost";

/** Why a socket of the app's ended: `retry` says whether a new one may help, `status` the hub's answer to a refused one. */
export type SocketClose = { code?: number | null; reason?: string; retry?: boolean; status?: number | null; error?: string };
/** What the app tells about a WebSocket it opened for the page: open, each message, then close, unless the page closed it itself. */
export type SocketEvent = (...event: [kind: "open"] | [kind: "message", text: string] | [kind: "close", end: SocketClose]) => void;
/** A WebSocket the app opened for the page; `send` rejects once the socket is gone. */
export type NativeSocket = { send: (data: string) => Promise<unknown>; close: () => void };

/**
 * Notifications through Apple, what Spanwire's iPhone app adds to the hub (Spanwire/native's bridge, push.rs) in a build with them
 * (Spanwire/spanwire#464): `on` asks the person, registers the device with Apple and hands the hub its device token, resolving with it;
 * `off` asks Apple to stop and takes the token back from the hub.
 */
export type NativePush = {
  readonly apple: {
    on: (lang: string) => Promise<string>;
    off: () => Promise<void>;
  };
};

/** The transport Spanwire's app puts on window (#318). */
export type NativeHub = {
  /** Whether the app holds a token; "spanwire:hub" on window after every change. */
  readonly signedIn: boolean;
  /** Signs in in the system browser (RFC 8252), resolving once the app has its tokens; the password never enters the app. */
  signIn: () => Promise<void>;
  /** Forgets the app's tokens. */
  signOut: () => Promise<void>;
  request: (method: string, path: string, body?: unknown) => Promise<Reply>;
  /** Follows a stream until the returned function is called, telling `state` how its connection goes. */
  stream: (path: string, events: string[], on: OnEvent, state?: (state: StreamState) => void) => () => void;
  /**
   * Opens a WebSocket to the hub with the app's token, for /api/live/acp only (Spanwire/spanwire#498). An app built before it has none.
   */
  socket?: (path: string, on: SocketEvent) => NativeSocket;
  /** Notifications through Apple (Spanwire/spanwire#464), on the iPhone in a build with them; no app built before it has any. */
  push?: NativePush;
};

declare global {
  /** The browser's window, with what the native app adds to it. */
  interface Window {
    /** Set by the native app (Spanwire/native): its way to the hub, and this machine's stations by their door's name (client/local.ts). */
    spanwireNative?: {
      hub: NativeHub;
      platform?: "macos" | "windows" | "linux";
      stations?: Record<string, DoorStation>;
      /** One request to a station's local door, resolving with its response frame (Spanwire/native's bridge). */
      request?: (station: string, action: string, args: Record<string, unknown>) => Promise<{ ok?: boolean; result?: unknown; error?: string }>;
    };
  }
}

/** The header with which a page's own call to /api/v1 goes by its cookie (backend/hub/paths.ts, PAGE_HEADER). */
const PAGE_HEADER = "x-spanwire-page";

const native = (): NativeHub | undefined => (typeof window === "undefined" ? undefined : window.spanwireNative?.hub);

/** The app's way to the hub when the UI runs in Spanwire's app; undefined in a browser. */
export function nativeHub(): NativeHub | undefined {
  return native();
}

/** Calls the hub: `path` from the origin, e.g. /api/v1/stations. */
export async function request(method: string, path: string, body?: unknown): Promise<Reply> {
  const app = native();
  if (app) {
    return app.request(method, path, body);
  }
  const init: RequestInit = { method, credentials: "same-origin", headers: { [PAGE_HEADER]: "1" } };
  if (body !== undefined) {
    init.headers = { [PAGE_HEADER]: "1", "content-type": "application/json" };
    init.body = JSON.stringify(body);
  }
  const res = await fetch(path, init);
  const text = await res.text();
  return { status: res.status, body: text ? (JSON.parse(text) as unknown) : undefined };
}

/** The hub's health, asked before a stream is opened again (#55). */
const HEALTH = "/health";
/** The shortest wait between two asks of the hub's health; they grow from it to LONGEST_WAIT (#55). */
const FIRST_WAIT = 1000;
/** The longest wait between two asks of the hub's health (#55). */
const LONGEST_WAIT = 30_000;

/**
 * A browser's stream that comes back (#55): while the hub restarts, its proxy answers 502, an EventSource closes itself and never tries
 * again, so the hub's health is asked after a wait that grows from 1 s to 30 s, and the stream is opened again once the hub answers ok. It
 * gives up — "lost" — on a stream opened after a healthy hub that closes without ever having opened: that is the hub's answer for a person
 * signed out or a path that isn't there, and trying again cannot help.
 */
class Keeper {
  /** The stream now open, or null while it waits for the hub. */
  private source: EventSource | null = null;
  /** Whether the stream now open has opened. */
  private opened = false;
  /** Whether the stream now open was opened after the hub answered ok. */
  private reopened = false;
  /** How long the last wait was, and so how long the next one is; 0 before the first. */
  private wait = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Whether the returned function was called: nothing is opened after it. */
  private ended = false;

  constructor(
    private readonly path: string,
    private readonly events: string[],
    private readonly on: OnEvent,
    private readonly state: (state: StreamState) => void,
  ) {}

  /** Closes the stream and ends any wait. */
  stop(): void {
    this.ended = true;
    clearTimeout(this.timer);
    this.source?.close();
  }

  /** Opens the stream, and listens to it as long as it is the one followed. */
  start(): void {
    this.opened = false;
    const source = new EventSource(this.path, { withCredentials: true });
    this.source = source;
    source.addEventListener("open", () => this.up());
    source.addEventListener("error", () => this.dropped(source));
    for (const event of this.events) {
      source.addEventListener(event, e => this.on(event, JSON.parse((e as MessageEvent<string>).data) as unknown));
    }
  }

  private up(): void {
    this.opened = true;
    this.wait = 0;
    this.state("live");
  }

  private dropped(source: EventSource): void {
    if (this.ended || source !== this.source) {
      return;
    }
    if (source.readyState !== EventSource.CLOSED) {
      this.state("connecting");
      return;
    }
    source.close();
    this.source = null;
    if (!this.opened && this.reopened) {
      this.state("lost");
      return;
    }
    this.state("connecting");
    this.waiting();
  }

  /** Waits, then asks the hub's health, and opens the stream again once it answers ok. */
  private waiting(): void {
    this.wait = this.wait ? Math.min(this.wait * 2, LONGEST_WAIT) : FIRST_WAIT;
    this.timer = setTimeout(() => void this.ask(), this.wait);
  }

  private async ask(): Promise<void> {
    let ok = false;
    try {
      ok = (await fetch(HEALTH, { method: "GET", credentials: "same-origin" })).ok;
    } catch {
      ok = false;
    }
    if (this.ended) {
      return;
    }
    if (!ok) {
      this.waiting();
      return;
    }
    this.reopened = true;
    this.start();
  }
}

/** Follows a live stream (`path` from the origin, e.g. /api/live/sessions) for the named events, until the returned function is called. */
export function stream(path: string, events: string[], on: OnEvent, state: (state: StreamState) => void = () => undefined): () => void {
  const app = native();
  if (app) {
    return app.stream(path, events, on, state);
  }
  const keeper = new Keeper(path, events, on, state);
  keeper.start();
  return () => keeper.stop();
}

/** A refusal as the hub words it: its status, its English message and its code. */
export type Refusal = { status: number; error: string; code: string };
/** An operation's success, or the hub's refusal. */
export type Answer<T> = { ok: true; value: T } | ({ ok: false } & Refusal);

/** What `of` takes from a success, or `otherwise` when the hub refused. */
export function pick<T, R>(answer: Answer<T>, of: (value: T) => R, otherwise: R): R {
  if (answer.ok) {
    return of(answer.value);
  }
  return otherwise;
}

type Op = keyof Operations;
/** What an operation takes: its path parameters, its query and its body, each only where it has them. */
export type Input<K extends Op> = ([Operations[K]["params"]] extends [never] ? object : { params: Record<Operations[K]["params"], string> }) &
  ([Operations[K]["query"]] extends [never] ? object : { query?: Operations[K]["query"] }) &
  ([Operations[K]["body"]] extends [never] ? object : { body: Operations[K]["body"] });

/** The path of an operation with its parameters and query filled in. */
export function pathOf(op: Op, input: { params?: Record<string, string>; query?: object }): string {
  let path = `/api/v1${OPERATIONS[op].path}`;
  for (const [k, v] of Object.entries(input.params ?? {})) {
    path = path.replace(`{${k}}`, encodeURIComponent(v));
  }
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(input.query ?? {})) {
    if (v !== undefined && v !== null) {
      query.set(k, String(v));
    }
  }
  return query.size ? `${path}?${query}` : path;
}

/** Calls an operation of /api/v1 by its operationId. */
export async function call<K extends Op>(op: K, ...input: object extends Input<K> ? [Input<K>?] : [Input<K>]): Promise<Answer<Operations[K]["ok"]>> {
  const given = (input[0] ?? {}) as { params?: Record<string, string>; query?: object; body?: unknown };
  const r = await request(OPERATIONS[op].method, pathOf(op, given), given.body);
  if (r.status >= 200 && r.status < 300) {
    if (OPERATIONS[op].method !== "GET" && typeof window !== "undefined") {
      window.dispatchEvent(new Event(CHANGED));
    }
    return { ok: true, value: r.body as Operations[K]["ok"] };
  }
  const refused = (r.body ?? {}) as Partial<Refusal>;
  return { ok: false, status: r.status, error: refused.error ?? `the hub answered ${r.status}`, code: refused.code ?? "unknown" };
}

/** The event on window after a call changed something: what reads once per page (the side bar) reads again, as a server page did. */
export const CHANGED = "hub:changed";

type Stream = keyof Streams;
/** What to do with each event of a stream. */
export type Handlers<S extends Stream> = { [E in keyof Streams[S]]?: (data: Streams[S][E]) => void };

/**
 * Follows a live stream with a handler per event, until the returned function is called. `query` goes on the stream's path; `state` hears
 * how the connection goes.
 */
export function follow<S extends Stream>(path: S, handlers: Handlers<S>, query: Record<string, string> = {}, state?: (state: StreamState) => void): () => void {
  const q = new URLSearchParams(query);
  const on = handlers as Record<string, ((data: unknown) => void) | undefined>;
  return stream(q.size ? `${path}?${q}` : path, Object.keys(handlers), (event, data) => on[event]?.(data), state);
}

/**
 * A stream's first `event` once, the stream closed after it: for a view that reads what the stream shows without following it. A browser
 * keeps six connections to an origin over HTTP/1.1, so a page keeps open only the streams it follows.
 */
export function once<S extends Stream, E extends keyof Streams[S] & string>(path: S, event: E, query: Record<string, string> = {}): Promise<Streams[S][E]> {
  return new Promise(resolve => {
    const first = (data: Streams[S][E]) => {
      stop();
      resolve(data);
    };
    const stop = follow(path, { [event]: first } as unknown as Handlers<S>, query);
  });
}
