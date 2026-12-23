// The driven session view's source (#319): the view reads and steers a session only through a SessionSource, the hub's in a browser and in
// the app, a local door's in the app (#320). Fed with the wire's fixtures, the live part loses and doubles nothing across a reconnect.
import { afterEach, describe, expect, it, vi } from "vitest";
import { followSession } from "@/app/sessions/[station]/[session]/live-session";
import { hubSession, type SessionEvents, type SessionSource } from "@/app/sessions/[station]/[session]/session-source";
import { fold, stepOf, type Step } from "@/app/sessions/[station]/[session]/timeline";
import type { HistoryPage } from "@/client/types";
import { fixture } from "./fake-station";

/** The station's batch of a driven session's ACP messages (wire/fixtures/acp-batch.json). */
type AcpBatch = { method?: string; params?: unknown }[];

const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
// Numbered as the hub numbers what it relays (Spanwire ADR 0082).
const BATCH = fixture<AcpBatch>("acp-batch.json").map((message, i) => ({ seq: i + 1, message }));

/** A source that plays the batch: what it sends, and how it is followed (the `after` each connection asked for). */
function fakeSource() {
  const followed: (number | null)[] = [];
  let on: SessionEvents | undefined;
  const source: SessionSource = {
    history: async () => ({ ok: true, value: { page: { entries: [], before: null } as unknown as HistoryPage, seq: 0 } }),
    prompt: async () => ({ ok: true, value: undefined }),
    cancel: async () => ({ ok: true, value: undefined }),
    answer: async () => ({ ok: true, value: undefined }),
    mode: async () => ({ ok: true, value: undefined }),
    reload: async () => ({ ok: true, value: undefined }),
    stop: async () => ({ ok: true, value: undefined }),
    href: id => id,
    follow: (after, events) => {
      followed.push(after);
      on = events;
      return () => (on = undefined);
    },
  };
  /** Sends the batch's messages from index `from` to `to` (not included). */
  const send = (from: number, to: number) => BATCH.slice(from, to).forEach(m => on?.message(m.seq, m.message));
  return { source, followed, send, events: () => on };
}

/** Follows the fake source as the page does, collecting the steps. */
function follow(source: SessionSource, after: number | null) {
  const steps: Step[] = [];
  const on = {
    state: () => {},
    steps: (more: Step[]) => steps.push(...more),
    reload: () => {},
  };
  const stop = followSession(source, SESSION, after, on, () => {});
  return { steps, stop };
}

const ONCE = fold(BATCH.flatMap(m => stepOf(m.message, SESSION) ?? []));

describe("the live session over a source", () => {
  it("folds the batch as reading it once does", () => {
    const fake = fakeSource();
    const { steps } = follow(fake.source, 0);
    fake.send(0, BATCH.length);
    expect(fold(steps)).toEqual(ONCE);
    expect(fake.followed).toEqual([0]);
  });

  it("loses and doubles nothing when the connection sends again what it sent before", () => {
    const fake = fakeSource();
    const { steps } = follow(fake.source, 0);
    fake.send(0, 4);
    // A reconnect that went on from too early: the source sends the last two again, then the rest.
    fake.send(2, BATCH.length);
    expect(fold(steps)).toEqual(ONCE);
  });

  it("follows nothing more once stopped", () => {
    const fake = fakeSource();
    const { steps, stop } = follow(fake.source, 0);
    fake.send(0, 2);
    stop();
    fake.send(2, BATCH.length);
    expect(steps).toHaveLength(BATCH.slice(0, 2).flatMap(m => stepOf(m.message, SESSION) ?? []).length);
  });
});

describe("the hub's source", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("steers the session through /api/v1 with its station", async () => {
    const asked: [string, string, unknown][] = [];
    vi.stubGlobal("fetch", async (url: string, init: { method: string; body?: string }) => {
      asked.push([init.method, url, init.body ? JSON.parse(init.body) : undefined]);
      return new Response(JSON.stringify({}), { status: 200 });
    });
    const hub = hubSession({ station: "st 1", session: "se-1" });
    await hub.prompt("hello");
    await hub.cancel();
    await hub.answer({ request: "r1", option: "allow" });
    await hub.mode("plan");
    await hub.reload();
    expect(asked).toEqual([
      ["POST", "/api/v1/sessions/se-1/prompt", { station: "st 1", text: "hello" }],
      ["POST", "/api/v1/sessions/se-1/cancel", { station: "st 1" }],
      ["POST", "/api/v1/sessions/se-1/answer", { station: "st 1", request: "r1", option: "allow" }],
      ["POST", "/api/v1/sessions/se-1/mode", { station: "st 1", mode: "plan" }],
      ["POST", "/api/v1/sessions/se-1/reload", { station: "st 1" }],
    ]);
  });

  it("follows /api/live/session after the history's seq, each relayed message with its seq", () => {
    const opened: { url: string; listeners: Map<string, (e: { data: string }) => void> }[] = [];
    vi.stubGlobal(
      "EventSource",
      class {
        static readonly CLOSED = 2;
        readonly listeners = new Map<string, (e: { data: string }) => void>();
        constructor(url: string) {
          opened.push({ url, listeners: this.listeners });
        }
        addEventListener(event: string, on: (e: { data: string }) => void) {
          this.listeners.set(event, on);
        }
        close() {}
      },
    );
    const got: [number, unknown][] = [];
    const on = {
      state: () => {},
      message: (seq: number, m: unknown) => got.push([seq, m]),
      reload: () => {},
    };
    hubSession({ station: "st-1", session: "se-1" }).follow(7, on, () => {});
    expect(opened[0]?.url).toBe("/api/live/session?station=st-1&session=se-1&after=7");
    opened[0]?.listeners.get("acp")?.({ data: JSON.stringify({ seq: 8, message: { method: "session/update" } }) });
    expect(got).toEqual([[8, { method: "session/update" }]]);
  });
});
