// The WebSocket to the hub's ACP endpoint (/api/live/acp, ADR 0079) as the ACP SDK's stream. In a browser it is opened with a fresh ticket,
// since a browser can't send a token on a WebSocket; Spanwire's app opens it itself with its own token (Spanwire/spanwire#498).
import { createWebSocketStream } from "@agentclientprotocol/sdk/experimental/ws-client";
import type { Stream } from "@agentclientprotocol/sdk";
import { nativeHub, request, type NativeHub, type NativeSocket } from "./hub";

const PATH = "/api/live/acp";

/** The hub refused a ticket; `status` says why. */
export class TicketRefused extends Error {
  constructor(readonly status: number) {
    super(`the hub answered ${status}`);
  }
}

/** The app's socket, shaped as the WebSocket the SDK's stream takes. */
function bridged(open: NonNullable<NativeHub["socket"]>) {
  return class extends EventTarget {
    readyState = 0;
    private readonly socket: NativeSocket;
    constructor() {
      super();
      this.socket = open(PATH, {
        open: () => {
          this.readyState = 1;
          this.dispatchEvent(new Event("open"));
        },
        message: data => this.dispatchEvent(new MessageEvent("message", { data })),
        close: () => this.dispatchEvent(new Event("close")),
      });
    }
    send(data: string) {
      this.socket.send(data);
    }
    close() {
      this.socket.close();
      this.dispatchEvent(new Event("close"));
    }
  };
}

/** A new connection to the hub's ACP endpoint; every one asks for its own ticket. */
export async function openAcpStream(): Promise<Stream> {
  const app = nativeHub()?.socket;
  if (app) {
    return createWebSocketStream(PATH, { WebSocket: bridged(app) });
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
