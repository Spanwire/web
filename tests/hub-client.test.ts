// The UI's hub client (#316, ADR 0073): in a browser, same-origin fetch with the page header and EventSource; in the app, the native
// transport; typed calls by operationId with their path, query and body; and the generated types kept up to date with the descriptions.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { call, CHANGED, follow, once, pathOf, request, stream } from "@/client/hub";
// @ts-expect-error: a plain module without types
import { hubTypes } from "@/scripts/hub-types.mjs";

/** An EventSource that records its listeners, so a test can send it events. */
class FakeSource {
  /** The last one made. */
  static last: FakeSource;
  /** Its listeners by event. */
  readonly listeners = new Map<string, (e: { data: string }) => void>();
  /** As EventSource's: a source that gave up is CLOSED. */
  static readonly CLOSED = 2;
  /** Its connection, as EventSource's readyState. */
  readyState = 0;
  /** Whether close() was called. */
  closed = false;
  constructor(
    readonly url: string,
    readonly init: { withCredentials: boolean },
  ) {
    FakeSource.last = this;
  }
  /** Records or answers a listener. */
  addEventListener(event: string, on: (e: { data: string }) => void) {
    this.listeners.set(event, on);
  }
  /** Closes it. */
  close() {
    this.closed = true;
  }
}

const SESSIONS = "/api/live/sessions";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("in a browser", () => {
  it("calls /api/v1 same-origin with the page header, and reads the answer", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ id: "w1" }), { status: 201 }));
    vi.stubGlobal("fetch", fetch);
    const r = await call("createWorkspace", { body: { orgId: "o1", name: "Ops" } });
    expect(r).toEqual({ ok: true, value: { id: "w1" } });
    expect(fetch).toHaveBeenCalledWith("/api/v1/workspaces", {
      method: "POST",
      credentials: "same-origin",
      headers: { "x-spanwire-page": "1", "content-type": "application/json" },
      body: JSON.stringify({ orgId: "o1", name: "Ops" }),
    });
  });

  it("gives the hub's refusal, and a status alone when there is no body", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ error: "no such agent", code: "not_found" }), { status: 404 }));
    expect(await call("deleteAgent", { params: { agentId: "a 1" } })).toEqual({ ok: false, status: 404, error: "no such agent", code: "not_found" });
    vi.stubGlobal("fetch", async () => new Response(null, { status: 502 }));
    expect(await request("GET", "/api/v1/me")).toEqual({ status: 502, body: undefined });
    expect(await call("whoami")).toEqual({ ok: false, status: 502, error: "the hub answered 502", code: "unknown" });
  });

  it("fills in path parameters and leaves out a query value that isn't there", () => {
    expect(pathOf("deleteAgent", { params: { agentId: "a/1" } })).toBe("/api/v1/agents/a%2F1");
    expect(pathOf("listNotifications", { query: { limit: 5, before: undefined } })).toBe("/api/v1/notifications?limit=5");
  });

  it("follows a stream with EventSource and its cookie, one handler per event, until stopped", () => {
    vi.stubGlobal("EventSource", FakeSource);
    const seen: unknown[] = [];
    const reload = () => seen.push("reload");
    const stop = follow("/api/live/session", { acp: seen.push.bind(seen), reload }, { station: "box", session: "s1" });
    const source = FakeSource.last;
    expect(source.url).toBe("/api/live/session?station=box&session=s1");
    expect(source.init).toEqual({ withCredentials: true });
    source.listeners.get("acp")!({ data: '{"seq":1}' });
    source.listeners.get("reload")!({ data: "{}" });
    expect(seen).toEqual([{ seq: 1 }, "reload"]);
    stop();
    expect(source.closed).toBe(true);
    follow(SESSIONS, {});
    expect(FakeSource.last.url).toBe(SESSIONS);
  });

  it("tells how a stream's connection goes: live when open, connecting after a drop, lost when the browser gave up", () => {
    vi.stubGlobal("EventSource", FakeSource);
    const states: string[] = [];
    follow(SESSIONS, {}, {}, s => states.push(s));
    const source = FakeSource.last;
    const none = { data: "" };
    source.listeners.get("open")!(none);
    source.listeners.get("error")!(none);
    source.readyState = FakeSource.CLOSED;
    source.listeners.get("error")!(none);
    expect(states).toEqual(["live", "connecting", "lost"]);
  });
});

describe("in Spanwire's app", () => {
  it("goes through window.spanwireNative.hub for calls and streams", async () => {
    const stop = vi.fn();
    const hub = { request: vi.fn(async () => ({ status: 200, body: { handle: "ana" } })), stream: vi.fn(() => stop) };
    vi.stubGlobal("window", { spanwireNative: { hub } });
    expect(await call("whoami")).toEqual({ ok: true, value: { handle: "ana" } });
    expect(hub.request).toHaveBeenCalledWith("GET", "/api/v1/me", undefined);
    const on = vi.fn();
    expect(stream("/api/live/notifications", ["notifications"], on)).toBe(stop);
    expect(hub.stream).toHaveBeenCalledWith("/api/live/notifications", ["notifications"], on, expect.any(Function));
  });
});

describe("client/hub-types.ts", () => {
  it("is what openapi.json and live.schema.json give (npm run generate)", async () => {
    expect(readFileSync(join(import.meta.dirname, "..", "client", "hub-types.ts"), "utf8")).toBe(await hubTypes());
  });
});

describe("once", () => {
  it("gives a stream's first event and closes the stream", async () => {
    vi.stubGlobal("EventSource", FakeSource);
    const first = once("/api/live/messages", "chat");
    FakeSource.last.listeners.get("chat")!({ data: JSON.stringify({ you: "ana", conversations: [] }) });
    expect(await first).toEqual({ you: "ana", conversations: [] });
    expect(FakeSource.last.closed).toBe(true);
  });
});

describe("after a change", () => {
  it("tells the page a call changed something, and not for a read or a refusal", async () => {
    const page = new EventTarget();
    const heard = vi.fn();
    page.addEventListener(CHANGED, heard);
    vi.stubGlobal("window", page);
    const answers = [201, 200, 409];
    vi.stubGlobal("fetch", async () => new Response("{}", { status: answers.shift() }));
    await call("createOrganization", { body: { name: "Acme" } });
    await call("listOrganizations");
    await call("createOrganization", { body: { name: "Acme" } });
    expect(heard).toHaveBeenCalledOnce();
  });
});
