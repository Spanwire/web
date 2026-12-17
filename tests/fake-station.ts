// A station that speaks the wire (ADR 0037) and nothing else, for tests: it opens the command stream, posts snapshots, and answers each
// command with what `answer` returns. The tests call it against the route function; the e2e tests against a running Spanwire over HTTP.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { eventBlocks } from "./sse";

/** A command as the station gets it on the stream. */
export type Command = { id: string; action: string; args: Record<string, unknown> };
/** What the station answers to a command: its result, or its error. */
export type WireResult = { ok: true; result?: unknown } | { ok: false; error: string };
/** How the fake station reaches Spanwire: the route function in tests, fetch in the e2e tests. */
export type Call = (req: Request) => Promise<Response>;

const FIXTURES = join(import.meta.dirname, "..", "wire", "fixtures");
/** A fixture from wire/fixtures, parsed. */
export const fixture = <T = Record<string, unknown>>(name: string): T => JSON.parse(readFileSync(join(FIXTURES, name), "utf8")) as T;

/** A station that speaks the wire, its commands recorded and answered with `answer`. */
export class FakeStation {
  /** The commands the hub sent, in order. */
  readonly commands: Command[] = [];
  /** What `sendSnapshot` reports when given nothing else. */
  snapshot: Record<string, unknown> = fixture("snapshot.json");
  /** How it answers a command; `null` leaves it unanswered. */
  answer: (c: Command) => WireResult | Promise<WireResult> | null = () => ({ ok: true, result: {} });
  private controller: AbortController | null = null;
  private reading: Promise<void> | null = null;
  private waiters: (() => void)[] = [];
  /** The boundary it sends in Station-Boundary (protocol 8, ADR 0065); null sends none, which is connected. */
  boundary: string | null = null;
  /** Why the stream ended: "closed" when Spanwire ended it, "aborted" when this station did. */
  ended: string | null = null;

  constructor(
    private readonly call: Call,
    private readonly base: string,
    private readonly token: string,
    private readonly protocol = "2",
  ) {}

  private request(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
    return this.call(
      new Request(this.base + path, {
        method,
        headers: {
          authorization: `Bearer ${this.token}`,
          "station-protocol": this.protocol,
          ...(this.boundary !== null && { "station-boundary": this.boundary }),
          ...(body !== undefined && { "content-type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      }),
    );
  }

  /** Opens the command stream; resolves with Spanwire's answer once the headers are in. */
  async connect(): Promise<Response> {
    this.controller = new AbortController();
    this.ended = null;
    const res = await this.request("GET", "/station/v1/commands", undefined, this.controller.signal);
    if (res.status === 200 && res.body) {
      this.reading = this.readCommands(res.body.getReader());
    }
    return res;
  }

  /** Reads the command stream until it ends, handling each command; then says how it ended. */
  private async readCommands(reader: ReadableStreamDefaultReader<Uint8Array>) {
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      for (let r = await reader.read(); !r.done; r = await reader.read()) {
        const { blocks, rest } = eventBlocks(buffer + decoder.decode(r.value, { stream: true }));
        buffer = rest;
        blocks.forEach(block => this.received(block));
      }
      this.ended = "closed";
    } catch {
      this.ended = this.controller?.signal.aborted ? "aborted" : "closed";
    }
  }

  /** Handles a block when it is a command; other events (pings) are ignored. */
  private received(block: string) {
    const lines = block.split("\n");
    if (lines.includes("event: command")) {
      const data = lines.filter(l => l.startsWith("data: ")).map(l => l.slice(6));
      this.handle(JSON.parse(data.join("\n")) as Command);
    }
  }

  private async handle(c: Command) {
    this.commands.push(c);
    for (const w of this.waiters.splice(0)) {
      w();
    }
    const r = await this.answer(c);
    if (r) {
      await this.result(c.id, r);
    }
  }

  /** Resolves once `n` commands came in. */
  async commandsIn(n: number, ms = 5000): Promise<Command[]> {
    const until = Date.now() + ms;
    while (this.commands.length < n) {
      if (Date.now() > until) {
        throw new Error(`only ${this.commands.length} of ${n} commands came in`);
      }
      await new Promise<void>(r => {
        this.waiters.push(r);
        setTimeout(r, 50);
      });
    }
    return this.commands;
  }

  /** Resolves when Spanwire ended the stream. */
  async closedBySpanwire(): Promise<void> {
    await this.reading;
  }

  /** Reports its sessions, as a station does on every change. */
  sendSnapshot(snapshot = this.snapshot): Promise<Response> {
    return this.request("POST", "/station/v1/snapshot", snapshot);
  }

  /** Reports its presence, as a presence-only station does (protocol 8). */
  presence(report: unknown = fixture("presence.json")): Promise<Response> {
    return this.request("POST", "/station/v1/presence", report);
  }

  /** Posts a batch of driven sessions' ACP messages (protocol 4). */
  postACP(batch: unknown): Promise<Response> {
    return this.request("POST", "/station/v1/acp", batch);
  }

  /** Asks for a driven session's token, as a station resuming it does (protocol 4). */
  sessionToken(sessionId: string, continues?: string): Promise<Response> {
    return this.request("POST", "/station/v1/session-token", continues ? { sessionId, continues } : { sessionId });
  }

  /** Answers the command `id` with `r`. */
  result(id: string, r: WireResult): Promise<Response> {
    return this.request("POST", `/station/v1/results/${encodeURIComponent(id)}`, r);
  }

  /** Drops the stream, as a station going away would. */
  async disconnect(): Promise<void> {
    this.controller?.abort();
    await this.reading?.catch(() => {});
  }
}
