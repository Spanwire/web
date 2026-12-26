// A hub session's connection (Spanwire/web #16, ADR 0079): an ACP client of /api/live/acp. Against a fake hub that runs the SDK's agent: the
// session is loaded on every connect with its newest page, a reconnect doubles and loses nothing and leaves nothing hanging, a permission
// prompt is answered over ACP, and a refused prompt is told.
import { RequestError } from "@agentclientprotocol/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { connectSession } from "@/app/sessions/[station]/[session]/acp-connection";
import { TicketRefused, openAcpStream } from "@/client/acp-socket";
import { promptOf } from "@/app/sessions/[station]/[session]/prompt";
import { stepOfNotification } from "@/app/sessions/[station]/[session]/session-thread";
import { fold } from "@/app/sessions/[station]/[session]/timeline";
import { ID, WHERE, ASK, chunk, connected, fakeClient, pause, state, textOf, until } from "./acp-client-setup";
import { fakeAcpHub } from "./fake-acp-hub";

const LOAD = "session/load";
const UPDATE = "session/update";
const PROMPT = "session/prompt";
const RELOAD = "_spanwire.app/reload";
const PERMIT = "session/request_permission";
const IMAGE = "data:image/png;base64,QUJD";

afterEach(() => vi.unstubAllGlobals());

describe("connecting", () => {
  it("initializes as a client that shows notices, and loads the newest page of <station>~<session>", async () => {
    const hub = fakeAcpHub();
    hub.script.history = [{ update: chunk("hi") }, { update: chunk("sub"), _meta: { "spanwire.app/subagent": "child" } }];
    hub.script.before = "p1";
    const c = fakeClient();
    const r = await connectSession(WHERE, c.client).agent.load(null);
    expect(hub.last().path).toBe("/api/live/acp");
    expect(hub.askedFor("initialize")).toMatchObject([{ clientCapabilities: { session: { notices: {} } } }]);
    expect(hub.askedFor(LOAD)).toMatchObject([{ sessionId: ID, _meta: { "spanwire.app/limit": 50 } }]);
    expect(r.ok && r.value.before).toBe("p1");
    expect(r.ok && r.value.updates.map(n => [n.sessionId, textOf(n)])).toEqual([
      ["se-1", "hi"],
      ["child", "sub"],
    ]);
    expect(c.lives).toEqual(["connecting", "live"]);
    expect(c.heard).toEqual([]);
  });

  it("reads older pages from /api/v1 with the cursor the load answered", async () => {
    const { hub, conn } = await connected();
    hub.older.push({ entries: [{ update: chunk("old"), _meta: { "spanwire.app/subagent": "child" } }], before: null });
    const r = await conn.agent.load("p1");
    expect(hub.requests.at(-1)).toEqual(["GET", "/api/v1/sessions/se-1?station=st-1&before=p1"]);
    expect(r).toMatchObject({ ok: true, value: { updates: [{ sessionId: "child" }], before: null } });
  });

  it("hears what comes live, but not the hub's note of who answered", async () => {
    const { hub, c } = await connected();
    await hub.last().client.notify(UPDATE, { sessionId: ID, update: chunk("live") });
    const note = { sessionUpdate: "notice", severity: "info", title: "Answered by bea", _meta: { "spanwire.app/answered": {} } } as never;
    await hub.last().client.notify(UPDATE, { sessionId: ID, update: note });
    await hub.last().client.notify(UPDATE, { sessionId: "st-1~other", update: chunk("not this") });
    const kinds = ["plan", "subagent_update", "notice"];
    for (const update of [
      { sessionUpdate: "plan", entries: [] },
      { sessionUpdate: "subagent_update", sessionId: "c" },
      { sessionUpdate: "notice", severity: "info", title: "x" },
    ]) {
      await hub.last().client.notify(UPDATE, { sessionId: ID, update: update as never });
    }
    await until(() => c.heard.length === 4);
    expect(c.heard.map(n => n.update.sessionUpdate)).toEqual(["agent_message_chunk", ...kinds]);
  });

  it("passes on the state and who answered from /api/live/session, and stops everything on close", async () => {
    const { hub, c, conn } = await connected();
    expect(hub.requests).toContainEqual(["STREAM", "/api/live/session?station=st-1&session=se-1"]);
    hub.stream("session", state([]));
    hub.stream("answered", { requestId: 7, answeredBy: "bea" });
    expect(c.told.states).toHaveLength(1);
    expect(c.told.taken).toEqual([["7", "bea"]]);
    conn.close();
    await pause();
    expect(hub.unfollowed()).toBe(true);
    expect(hub.last().closed).toBe(true);
    expect(hub.sockets).toHaveLength(1);
  });
});

describe("a reconnect", () => {
  it("loads again on a new socket and replaces what was read, so nothing is doubled or lost", async () => {
    const { hub, c, conn } = await connected();
    hub.script.history = [{ update: chunk("missed") }];
    hub.last().drop();
    await until(() => c.told.resets === 1);
    const r = await conn.agent.load(null);
    expect(hub.sockets).toHaveLength(2);
    expect(r.ok && r.value.updates.map(textOf)).toEqual(["missed"]);
    expect(c.lives).toEqual(["connecting", "live", "connecting", "connecting", "live"]);
  });

  it("opens a new socket when the hub says to load again", async () => {
    const { hub, c } = await connected();
    await hub.last().client.notify(RELOAD, { sessionId: ID });
    await until(() => c.told.resets === 1);
    expect(hub.sockets.map(s => s.closed)).toEqual([true, false]);
  });

  it("finishes a load whose connection broke on the next one", async () => {
    const hub = fakeAcpHub();
    let release = () => {};
    hub.script.load = () => new Promise(r => (release = r));
    const c = fakeClient();
    const loading = connectSession(WHERE, c.client).agent.load(null);
    await until(() => hub.askedFor(LOAD).length);
    hub.script.load = async () => {};
    hub.last().drop();
    release();
    expect(await loading).toMatchObject({ ok: true });
    expect(hub.sockets).toHaveLength(2);
    expect(c.told.resets).toBe(0);
  });

  it("says a prompt may not have arrived when the history read after the break doesn't hold it", async () => {
    const { hub, c, conn } = await connected();
    await conn.agent.prompt(promptOf("kept"));
    await conn.agent.prompt(promptOf("lost"));
    await until(() => hub.askedFor(PROMPT).length === 2);
    hub.script.history = [{ update: chunk("kept", "user_message_chunk") }];
    hub.last().drop();
    await until(() => c.told.resets === 1);
    expect(await conn.agent.load(null)).toMatchObject({ ok: true, value: { unconfirmed: [promptOf("lost")] } });
    expect(c.told.refused).toEqual([]);
  });

  it("withdraws what it asked, and asks anew what the new connection is asked", async () => {
    const { hub, c } = await connected();
    hub
      .last()
      .client.request(PERMIT, ASK)
      .catch(() => {});
    await until(() => c.asked.length);
    hub.last().drop();
    await until(() => c.asked[0]!.signal.aborted && c.told.resets);
    hub
      .last()
      .client.request(PERMIT, ASK)
      .catch(() => {});
    await until(() => c.asked.length === 2);
    expect(c.asked[1]!.signal.aborted).toBe(false);
  });
});

describe("prompting", () => {
  it("shows the prompt at once and sends it without waiting for the turn", async () => {
    const { hub, c, conn } = await connected();
    expect(await conn.agent.prompt(promptOf("hello"))).toMatchObject({ ok: true });
    expect(c.heard).toMatchObject([{ sessionId: "se-1", update: chunk("hello", "user_message_chunk") }]);
    await until(() => hub.askedFor(PROMPT).length);
    expect(hub.askedFor(PROMPT)).toEqual([{ sessionId: ID, prompt: [{ type: "text", text: "hello" }] }]);
  });

  it("shows two prompts sent in a row as two (Spanwire #298)", async () => {
    const { conn, c } = await connected();
    await conn.agent.prompt(promptOf("Paint the door green", [IMAGE]));
    await conn.agent.prompt(promptOf("And oil the hinges"));
    const rows = fold(c.heard.map(n => stepOfNotification(n, n.sessionId))).items;
    expect(rows).toMatchObject([{ text: "Paint the door green", images: [IMAGE] }, { text: "And oil the hinges" }]);
  });

  it("sends the prompt's images as ACP's blocks, and shows each block", async () => {
    const { hub, c, conn } = await connected();
    const prompt = promptOf("look", [IMAGE]);
    await conn.agent.prompt(prompt);
    expect(c.heard.map(n => n.update)).toMatchObject(prompt.map(content => ({ sessionUpdate: "user_message_chunk", content })));
    await until(() => hub.askedFor(PROMPT).length);
    expect(hub.askedFor(PROMPT)).toEqual([
      {
        sessionId: ID,
        prompt: [
          { type: "text", text: "look" },
          { type: "image", mimeType: "image/png", data: "QUJD" },
        ],
      },
    ]);
  });

  it("tells the agent's refusal", async () => {
    const { hub, c, conn } = await connected();
    hub.script.prompt = () => Promise.reject(RequestError.invalidParams(undefined, "it is a subagent session"));
    await conn.agent.prompt(promptOf("hello"));
    await until(() => c.told.refused.length);
    expect(c.told.refused[0]).toContain("it is a subagent session");
  });

  it("loads again when whether the turn ended is not known", async () => {
    const { hub, c, conn } = await connected();
    hub.script.prompt = () => Promise.reject(new RequestError(-32603, "lost", { "spanwire.app/turnEnd": "unknown" }));
    await conn.agent.prompt(promptOf("hello"));
    await until(() => c.told.resets);
    expect(c.told.refused).toEqual([]);
  });

  it("cancels and sets the mode over ACP", async () => {
    const { hub, conn } = await connected();
    await conn.agent.cancel();
    expect(await conn.agent.setMode("plan")).toMatchObject({ ok: true });
    await until(() => hub.askedFor("session/cancel").length);
    expect(hub.askedFor("session/cancel")).toEqual([{ sessionId: ID }]);
    expect(hub.askedFor("session/set_mode")).toEqual([{ sessionId: ID, modeId: "plan" }]);
  });

  it("doesn't call a connection the page closed a refusal", async () => {
    const { hub, c, conn } = await connected();
    await conn.agent.prompt(promptOf("hello"));
    await until(() => hub.askedFor(PROMPT).length);
    await hub.last().client.notify(RELOAD, { sessionId: ID });
    await until(() => c.told.resets);
    expect(c.told.refused).toEqual([]);
    expect(await conn.agent.load(null)).toMatchObject({ ok: true, value: { unconfirmed: [promptOf("hello")] } });
  });

  it("refuses to send while there is no connection", async () => {
    const { hub, conn } = await connected();
    hub.last().drop();
    await pause(0);
    const offline = { ok: false, error: "offline" };
    expect(await conn.agent.prompt(promptOf("x"))).toEqual(offline);
    expect(await conn.agent.cancel()).toEqual(offline);
    // Its retry would otherwise open a socket in a later test.
    conn.close();
  });
});

describe("the app's socket", () => {
  it.each([
    [{ retry: false, status: 401 }, "refused 401"],
    [{ retry: false, error: "the app refused the socket" }, "refused undefined"],
  ])("is lost, without another socket, when the app says a new one won't help (%o)", async (refuse, error) => {
    const hub = fakeAcpHub();
    hub.script.refuse = refuse;
    const c = fakeClient();
    const conn = connectSession(WHERE, c.client);
    expect(await conn.agent.load(null)).toEqual({ ok: false, error });
    expect([c.lives.at(-1), hub.sockets.length]).toEqual(["lost", 1]);
    conn.close();
  });

  it("opens another when one closes before it opened and a new one may help", async () => {
    const hub = fakeAcpHub();
    hub.script.refuse = { retry: true, error: "the hub is starting" };
    const c = fakeClient();
    const conn = connectSession(WHERE, c.client);
    const loading = conn.agent.load(null);
    await until(() => hub.sockets.length === 1 && hub.last().closed);
    hub.script.refuse = null;
    expect(await loading).toMatchObject({ ok: true });
    expect(hub.sockets).toHaveLength(2);
    conn.close();
  });
});

describe("giving up and retrying", () => {
  it("reads again once the station is back after a load that failed", async () => {
    const hub = fakeAcpHub();
    hub.script.load = () => Promise.reject(RequestError.invalidRequest(undefined, "the station is offline"));
    const c = fakeClient();
    const conn = connectSession(WHERE, c.client);
    expect(await conn.agent.load(null)).toMatchObject({ ok: false });
    hub.stream("session", state([], false));
    hub.stream("session", state([]));
    expect(c.told.resets).toBe(1);
  });

  it("asks for a ticket per connection, and offers it next to acp", async () => {
    const opened: [string, string[]][] = [];
    let n = 0;
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("location", { href: "https://hub.example/sessions/a/b" });
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ ticket: `t${++n}` }), { status: 200 }));
    vi.stubGlobal(
      "WebSocket",
      class extends EventTarget {
        constructor(url: string, protocols: string[]) {
          super();
          opened.push([url, protocols]);
        }
      },
    );
    await openAcpStream();
    await openAcpStream();
    expect(opened).toEqual([
      ["wss://hub.example/api/live/acp", ["acp", "spanwire-ticket.t1"]],
      ["wss://hub.example/api/live/acp", ["acp", "spanwire-ticket.t2"]],
    ]);
  });

  it("is lost, without retrying, when the hub refuses the ticket", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubGlobal(
      "EventSource",
      class extends EventTarget {
        close() {}
      },
    );
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ error: "sign in first" }), { status: 401 }));
    await expect(openAcpStream()).rejects.toThrow(TicketRefused);
    const c = fakeClient();
    const conn = connectSession(WHERE, c.client);
    expect(await conn.agent.load(null)).toEqual({ ok: false, error: "refused 401" });
    expect(c.lives.at(-1)).toBe("lost");
    conn.close();
  });
});
