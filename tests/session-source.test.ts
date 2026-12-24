// The hub's SessionSource (#319): the session view reads and steers a session through /api/v1 and /api/live/session, under its ACP seam
// (acp-connection.test.ts).
import { afterEach, describe, expect, it, vi } from "vitest";
import { hubSession } from "@/app/sessions/[station]/[session]/session-source";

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
    await hub.remoteControl?.(false);
    expect(asked).toEqual([
      ["POST", "/api/v1/sessions/se-1/prompt", { station: "st 1", text: "hello" }],
      ["POST", "/api/v1/sessions/se-1/cancel", { station: "st 1" }],
      ["POST", "/api/v1/sessions/se-1/answer", { station: "st 1", request: "r1", option: "allow" }],
      ["POST", "/api/v1/sessions/se-1/mode", { station: "st 1", mode: "plan" }],
      ["POST", "/api/v1/sessions/se-1/reload", { station: "st 1" }],
      ["POST", "/api/v1/sessions/se-1/remote-control", { station: "st 1", remoteControl: false }],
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
    const answers: [string, string | null][] = [];
    const on = {
      state: () => {},
      message: (seq: number, m: unknown) => got.push([seq, m]),
      answered: (request: string, by: string | null) => answers.push([request, by]),
      reload: () => {},
    };
    hubSession({ station: "st-1", session: "se-1" }).follow(7, on, () => {});
    expect(opened[0]?.url).toBe("/api/live/session?station=st-1&session=se-1&after=7");
    opened[0]?.listeners.get("acp")?.({ data: JSON.stringify({ seq: 8, message: { method: "session/update" } }) });
    expect(got).toEqual([[8, { method: "session/update" }]]);
    opened[0]?.listeners.get("answered")?.({ data: JSON.stringify({ requestId: 7, answeredBy: "marcel" }) });
    expect(answers).toEqual([["7", "marcel"]]);
  });
});
