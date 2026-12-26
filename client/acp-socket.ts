// The WebSocket to the hub's ACP endpoint (/api/live/acp, ADR 0079) as the ACP SDK's stream. In a browser it is opened with a fresh ticket,
// since a browser can't send a token on a WebSocket; Spanwire's app opens it itself with its own token (Spanwire/spanwire#498).
import { createWebSocketStream } from "@agentclientprotocol/sdk/experimental/ws-client";
import type { Stream } from "@agentclientprotocol/sdk";
import { nativeHub, request, type NativeHub, type NativeSocket } from "./hub";

const PATH = "/api/live/acp";

/** The hub refused a ticket or a socket; `status` says why (missing when the app doesn't say), `final` that asking again won't help. */
export class TicketRefused extends Error {
  constructor(
    readonly status: number | undefined,
    readonly final = [401, 403, 404].includes(status ?? 0),
  ) {
    super(`the hub answered ${status}`);
  }
}

/** The app's socket, shaped as the WebSocket the SDK's stream takes; `settled` hears whether it opened. */
function bridged(open: NonNullable<NativeHub["socket"]>, settled: (refused?: Error) => void) {
  return class extends EventTarget {
    readyState = 0;
    private readonly socket: NativeSocket;
    constructor() {
      super();
      this.socket = open(PATH, (...event) => {
        if (event[0] === "open") {
          this.readyState = 1;
          settled();
          this.dispatchEvent(new Event("open"));
        } else if (event[0] === "message") {
          this.dispatchEvent(new MessageEvent("message", { data: event[1] }));
        } else {
          const { retry, status } = event[1];
          settled(retry ? new Error("the socket closed before it opened") : new TicketRefused(status ?? undefined, true));
          this.dispatchEvent(new Event("close"));
        }
      });
    }
    send(data: string) {
      // A socket that is gone says so by closing.
      this.socket.send(data).catch(() => undefined);
    }
    close() {
      this.socket.close();
      this.dispatchEvent(new Event("close"));
    }
  };
}

/** The app's socket as a stream, once it opened. */
async function appStream(open: NonNullable<NativeHub["socket"]>): Promise<Stream> {
  let settled: (refused?: Error) => void = () => undefined;
  const opened = new Promise<void>((resolve, reject) => {
    // Only the first word counts: a close after open ends the stream itself.
    settled = refused => (refused ? reject(refused) : resolve());
  });
  const stream = createWebSocketStream(PATH, { WebSocket: bridged(open, e => settled(e)) });
  await opened;
  return stream;
}

/** A new connection to the hub's ACP endpoint; in a browser every one asks for its own ticket. */
export async function openAcpStream(): Promise<Stream> {
  const app = nativeHub()?.socket;
  if (app) {
    return appStream(app);
  }
  const reply = await request("POST", `${PATH}/ticket`);
  if (reply.status < 200 || reply.status >= 300) {
    throw new TicketRefused(reply.status);
  }
  const { ticket } = reply.body as { ticket: string };
  const url = new URL(PATH, globalThis.location.href);
  url.protocol = url.protocol === "http:" ? "ws:" : "wss:";
  return createWebSocketStream(url.href, { protocols: ["acp", `spanwire-ticket.${ticket}`] });
}
