// The hub's SessionSource (#319): control goes through /api/v1; the conversation over its ACP connection (acp-connection.test.ts).
import { afterEach, describe, expect, it, vi } from "vitest";
import { hubSession } from "@/app/sessions/[station]/[session]/session-source";

describe("the hub's source", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("controls the session through /api/v1 with its station", async () => {
    const asked: [string, string, unknown][] = [];
    vi.stubGlobal("fetch", async (url: string, init: { method: string; body?: string }) => {
      asked.push([init.method, url, init.body ? JSON.parse(init.body) : undefined]);
      return new Response(JSON.stringify({}), { status: 200 });
    });
    const hub = hubSession({ station: "st 1", session: "se-1" });
    await hub.answer({ request: "r1", option: "allow" });
    await hub.reload();
    await hub.remoteControl?.(false);
    expect(asked).toEqual([
      ["POST", "/api/v1/sessions/se-1/answer", { station: "st 1", request: "r1", option: "allow" }],
      ["POST", "/api/v1/sessions/se-1/reload", { station: "st 1" }],
      ["POST", "/api/v1/sessions/se-1/remote-control", { station: "st 1", remoteControl: false }],
    ]);
  });
});
