// A station that speaks the wire (ADR 0037) and nothing else, for tests: it opens the command stream, posts snapshots, and answers each
// command with what `answer` returns. The tests call it against the route function; the e2e tests against a running Spanwire over HTTP.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { eventBlocks } from "./sse";

/** A command as the station gets it on the stream. */
export type Command = { id: string; action: string; args: Record<string, unknown> };
/** What the station answers to a command: its result, or its error. */
export type WireResult = { ok: true; result?: unknown } | { ok: false; error: string };
/** An ACP message as the station gets it on the stream (`event: acp`, protocol 12). */
export type Acp = { jsonrpc: "2.0"; id?: string | number; method?: string; params?: Record<string, unknown>; result?: unknown; error?: unknown };
/** How the fake station reaches Spanwire: the route function in tests, fetch in the e2e tests. */
export type Call = (req: Request) => Promise<Response>;

const FIXTURES = join(import.meta.dirname, "..", "wire", "fixtures");
/** A fixture from wire/fixtures, parsed. */
export const fixture = <T = Record<string, unknown>>(name: string): T => JSON.parse(readFileSync(join(FIXTURES, name), "utf8")) as T;

/** A station that speaks the wire, its commands recorded and answered with `answer`. */
export class FakeStation {
  /** The commands the hub sent, in order. */
  readonly commands: Command[] = [];
  /** The ACP messages Spanwire sent it, in order. */
  readonly acp: Acp[] = [];
  /**
   * What it posts back for an ACP message Spanwire sent: the messages to post (at once, in one batch), or null for none. By default
   * acpDefault: a new session from the fixture, a prompt's echo, a load's replay from the fixture, `{}` for the rest.
   */
  respond: (m: Acp) => unknown[] | null | Promise<unknown[] | null> = m => acpDefault(m);
  /** What `sendSnapshot` reports when given nothing else. */
  snapshot: Record<string, unknown> = fixture("snapshot.json");
  /** What it answers a control command with, or null for no answer. */
  answer: (c: Command) => WireResult | Promise<WireResult> | null = () => ({ ok: true, result: {} });
  private controller: AbortController | null = null;
  private reading: Promise<void> | null = null;
  private waiters: (() => void)[] = [];
  /** The ACP messages being answered: disconnect waits for them, so no answer reaches the hub after its test. */
  private answering = new Set<Promise<void>>();
  /** The boundary it sends in Station-Boundary (protocol 8, ADR 0065); null sends none, which is connected. */
  boundary: string | null = null;
  /** Why the stream ended: "closed" when Spanwire ended it, "aborted" when this station did. */
  ended: string | null = null;

  constructor(
    private readonly call: Call,
    private readonly base: string,
    private readonly token: string,
    private readonly protocol = "12",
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
    const data = () =>
      JSON.parse(
        lines
          .filter(l => l.startsWith("data: "))
          .map(l => l.slice(6))
          .join("\n"),
      ) as unknown;
    if (lines.includes("event: command")) {
      this.handle(data() as Command);
    } else if (lines.includes("event: acp")) {
      const p = this.handleAcp(data() as Acp).catch(() => {});
      this.answering.add(p);
      void p.finally(() => this.answering.delete(p));
    }
  }

  private async handleAcp(m: Acp) {
    this.acp.push(m);
    for (const w of this.waiters.splice(0)) {
      w();
    }
    const out = await this.respond(m);
    if (out?.length) {
      await this.postACP(out);
    }
  }

  /** Resolves once `n` ACP messages came in. */
  async acpIn(n: number, ms = 5000): Promise<Acp[]> {
    const until = Date.now() + ms;
    while (this.acp.length < n) {
      if (Date.now() > until) {
        throw new Error(`only ${this.acp.length} of ${n} ACP messages came in`);
      }
      await new Promise<void>(r => {
        this.waiters.push(r);
        setTimeout(r, 50);
      });
    }
    return this.acp;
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

  /** Asks for a named session's agent, as a presence-only station does (protocol 10). */
  agentRequest(body: unknown): Promise<Response> {
    return this.request("POST", "/station/v1/agent-request", body);
  }

  /** Posts driven sessions' ACP messages, a plain array of JSON-RPC messages (protocol 12). */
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
    // An answer still held back (a promise the test never resolves) is not waited for past a second.
    await Promise.race([Promise.all(this.answering), new Promise(r => setTimeout(r, 1000))]);
  }
}

/** The session the fixtures' driven session is. */
export const FIXTURE_SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
/** The fixtures' permission request and question, by the ids the station posts them with (`<session>:<gen>:<id>`). */
export const PERMISSION_ID = `${FIXTURE_SESSION}:1:7`;
/** The fixtures' question (elicitation), by the id the station posts it with. */
export const QUESTION_ID = `${FIXTURE_SESSION}:1:8`;

/** The station's echo of a prompt it took (META.prompt). */
export function echoOf(m: Acp): Record<string, unknown> {
  const params = m.params as { sessionId: string; prompt: unknown[] };
  const text = (params.prompt[0] as { text?: string } | undefined)?.text ?? "";
  return {
    jsonrpc: "2.0",
    method: "session/update",
    params: {
      sessionId: params.sessionId,
      update: { sessionUpdate: "user_message_chunk", content: { type: "text", text } },
      _meta: { "spanwire.app/prompt": m.id },
    },
  };
}

/** A load's replay, the fixture's, under the id of the load Spanwire sent. */
export function loadOf(m: Acp): unknown[] {
  const replay = fixture<{ id?: string; params?: { _meta?: Record<string, unknown> } }[]>("acp-batch-load.json");
  return replay.map(x => (x.params ? { ...x, params: { ...x.params, _meta: { ...x.params._meta, "spanwire.app/load": m.id } } } : { ...x, id: m.id }));
}

/** What a station answers by default: a new session from the fixture, a prompt's echo, a load's replay, `{}` for any other request. */
export function acpDefault(m: Acp): unknown[] | null {
  if (m.id === undefined || m.method === undefined) {
    return null;
  }
  switch (m.method) {
    case "session/new":
      return [{ ...fixture<Record<string, unknown>>("acp-session-new-result.json"), id: m.id }];
    case "session/prompt":
      return [echoOf(m)];
    case "session/load":
      return loadOf(m);
    default:
      return [{ jsonrpc: "2.0", id: m.id, result: {} }];
  }
}
