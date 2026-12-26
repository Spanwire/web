// A hub for the session view's ACP connection (Spanwire/web #16), as Spanwire's app would give it: the socket bridge, /api/v1 and the live
// stream on window.spanwireNative.hub. Behind each socket runs the SDK's own agent, so both ends speak real ACP.
import { agent, type AgentContext, type AnyMessage, type SessionUpdate, type StopReason } from "@agentclientprotocol/sdk";
import { vi } from "vitest";
import type { NativeHub, OnEvent, SocketClose, SocketEvent } from "@/client/hub";

/** What the fake does with a request; a test changes what it answers. */
export type Script = {
  /** The history a load replays, and the cursor of what is older. */
  history: { update: SessionUpdate; _meta?: Record<string, unknown> }[];
  before: string | null;
  load: () => Promise<void>;
  prompt: () => Promise<{ stopReason: StopReason }>;
  /** Set: every new socket closes with this instead of opening. */
  refuse: SocketClose | null;
};

const UPDATE = "session/update";

/** One socket the page opened: the agent behind it, what it was asked, and how to end it. */
export type Socket = {
  path: string;
  client: AgentContext;
  asked: [string, unknown][];
  drop: () => void;
  closed: boolean;
};

/** An agent on the far side of one socket. */
function serve(path: string, on: SocketEvent, sockets: Socket[], script: Script) {
  let incoming: ReadableStreamDefaultController<AnyMessage>;
  const readable = new ReadableStream<AnyMessage>({
    start: c => {
      incoming = c;
    },
  });
  const writable = new WritableStream<AnyMessage>({
    write: m => {
      if (!socket.closed) {
        on("message", JSON.stringify(m));
      }
    },
  });
  const socket = { path, asked: [], closed: false } as unknown as Socket;
  const note = (method: string, params: unknown) => {
    socket.asked.push([method, params]);
  };
  const app = agent({ name: "hub" })
    .onConnect(c => {
      socket.client = c.client;
    })
    .onRequest("initialize", c => {
      note("initialize", c.params);
      return { protocolVersion: c.params.protocolVersion, agentCapabilities: { loadSession: true } };
    })
    .onRequest("session/load", async c => {
      note("session/load", c.params);
      await script.load();
      for (const e of script.history) {
        await c.client.notify(UPDATE, { sessionId: c.params.sessionId, ...e });
      }
      return { _meta: { "spanwire.app/before": script.before } };
    })
    .onRequest("session/prompt", c => {
      note("session/prompt", c.params);
      return script.prompt();
    })
    .onRequest("session/set_mode", c => {
      note("session/set_mode", c.params);
      return {};
    })
    .onNotification("session/cancel", c => note("session/cancel", c.params));
  app.connect({ readable, writable });
  /** Ends the socket; the page hears why unless it closed it itself, as with the app's. */
  const end = (why?: SocketClose) => {
    if (!socket.closed) {
      socket.closed = true;
      incoming.close();
      if (why) {
        on("close", why);
      }
    }
  };
  socket.drop = () => end({ retry: true });
  sockets.push(socket);
  queueMicrotask(() => {
    const refused = script.refuse;
    if (refused) {
      end(refused);
    } else {
      on("open");
    }
  });
  const send = (data: string) => {
    if (socket.closed) {
      return Promise.reject(new Error("no socket is open"));
    }
    incoming.enqueue(JSON.parse(data) as AnyMessage);
    return Promise.resolve();
  };
  return { send, close: () => end() };
}

/** Stubs window with the app's bridge to a fake hub; undo with vi.unstubAllGlobals(). */
export function fakeAcpHub() {
  const sockets: Socket[] = [];
  const requests: [string, string][] = [];
  const older: unknown[] = [];
  const script: Script = { history: [], before: null, load: async () => {}, prompt: () => new Promise(() => {}), refuse: null };
  let live: OnEvent | undefined;
  let unfollowed = false;
  const hub = {
    signedIn: true,
    request: async (method: string, path: string) => {
      requests.push([method, path]);
      return { status: 200, body: { page: older.shift(), seq: 0 } };
    },
    stream: (path: string, _events: string[], on: OnEvent) => {
      requests.push(["STREAM", path]);
      live = on;
      return () => {
        unfollowed = true;
      };
    },
    socket: (path: string, on: SocketEvent) => serve(path, on, sockets, script),
  } as unknown as NativeHub;
  vi.stubGlobal("window", { spanwireNative: { hub }, dispatchEvent: () => true });
  return {
    sockets,
    requests,
    older,
    script,
    /** An event of /api/live/session. */
    stream: (event: string, data: unknown) => live?.(event, data),
    unfollowed: () => unfollowed,
    last: () => sockets.at(-1)!,
    /** What the newest socket was asked of `method`. */
    askedFor: (method: string) =>
      sockets
        .at(-1)!
        .asked.filter(([m]) => m === method)
        .map(([, p]) => p),
  };
}
