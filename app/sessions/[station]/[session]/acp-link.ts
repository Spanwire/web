// An ACP connection that stays: opened, opened again after it drops (at once after `restart`, else after 1 s, doubling to 30 s), and given
// up only when the hub refuses the person or the session.
import type { ClientConnection, ClientContext } from "@agentclientprotocol/sdk";
import type { StreamState } from "@/client/hub";

/** The longest pause between two tries. */
const MAX_PAUSE = 30_000;

/** What the connection tells its keeper. */
export type LinkEvents = {
  live: (s: StreamState) => void;
  /** A connection is ready; `again` says it isn't the first. */
  up: (again: boolean) => void;
  /** The connection dropped. */
  down: () => void;
  /** Whether an error of opening is for good: retrying can't help. */
  final: (e: unknown) => boolean;
};

type Waiter = { resolve: (c: ClientContext) => void; reject: (e: unknown) => void };

/** Keeps a connection that `open` makes, initialized, until `close`. */
export class Link {
  private conn: ClientConnection | null = null;
  /** Why no connection will come any more. */
  private over: unknown = null;
  private connected = false;
  private pause = 0;
  private restarted = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly waiting: Waiter[] = [];

  constructor(
    private readonly open: () => Promise<ClientConnection>,
    private readonly on: LinkEvents,
  ) {
    this.dial();
  }

  /** The connection's agent, or null while there is none. */
  now(): ClientContext | null {
    return this.conn?.agent ?? null;
  }

  /** The connection's agent, waiting for one; rejects once given up or closed. */
  ready(): Promise<ClientContext> {
    if (this.over !== null) {
      return Promise.reject(this.over);
    }
    return this.conn ? Promise.resolve(this.conn.agent) : new Promise((resolve, reject) => this.waiting.push({ resolve, reject }));
  }

  /** Drops the connection and opens a new one at once. */
  restart(): void {
    if (this.conn) {
      this.restarted = true;
      this.conn.close();
    }
  }

  close(): void {
    clearTimeout(this.timer);
    this.end(new Error("closed"));
    this.conn?.close();
  }

  private end(e: unknown): void {
    this.over = e;
    this.waiting.splice(0).forEach(w => w.reject(e));
  }

  private dial(): void {
    this.on.live("connecting");
    this.open().then(
      c => (this.over === null ? this.up(c) : c.close()),
      e => this.over === null && this.failed(e),
    );
  }

  private retry(): void {
    this.timer = setTimeout(() => this.dial(), this.restarted ? 0 : this.pause || 1000);
    this.pause = this.restarted ? 0 : Math.min((this.pause || 500) * 2, MAX_PAUSE);
    this.restarted = false;
  }

  private up(c: ClientConnection): void {
    this.conn = c;
    this.pause = 0;
    this.on.live("live");
    this.on.up(this.connected);
    this.connected = true;
    this.waiting.splice(0).forEach(w => w.resolve(c.agent));
    void c.closed.then(() => this.dropped());
  }

  private dropped(): void {
    this.conn = null;
    if (this.over === null) {
      this.on.live("connecting");
      this.on.down();
      this.retry();
    }
  }

  private failed(e: unknown): void {
    if (this.on.final(e)) {
      this.on.live("lost");
      this.end(e);
    } else {
      this.retry();
    }
  }
}
