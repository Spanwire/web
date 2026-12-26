// A local session's connection (Spanwire/web #15, #16): the view is an ACP client of its session, here over the local door's source. Fed with the wire's
// fixtures, the live part loses and doubles nothing across a reconnect, and a permission prompt is asked once and withdrawn when the
// session no longer waits on it (answered elsewhere: the first answer wins, ADR 0055).
import type { RequestPermissionRequest, RequestPermissionResponse, SessionNotification } from "@agentclientprotocol/sdk";
import { describe, expect, it } from "vitest";
import { connectLocal, notificationOf, permissionOf } from "@/app/sessions/[station]/[session]/local-connection";
import type { SessionClient, State } from "@/app/sessions/[station]/[session]/session-connection";
import type { LocalSource, SessionEvents } from "@/app/sessions/[station]/[session]/local-source";
import type { Answering } from "@/app/sessions/[station]/[session]/session-source";
import { stepOfNotification } from "@/app/sessions/[station]/[session]/session-thread";
import { fold } from "@/app/sessions/[station]/[session]/timeline";
import type { HistoryPage, OpenRequest } from "@/client/types";
import type { Done } from "@/app/sessions/run-as";
import { promptOf } from "@/app/sessions/[station]/[session]/prompt";
import { fixture } from "./fake-station";

/** The station's batch of a driven session's ACP messages (wire/fixtures/acp-batch.json). */
type AcpBatch = { method?: string; params?: unknown }[];

const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
// Numbered as the hub numbers what it relays (Spanwire ADR 0082).
const BATCH = fixture<AcpBatch>("acp-batch.json").map((message, i) => ({ seq: i + 1, message }));
const NOTIFICATIONS = BATCH.flatMap(m => notificationOf(m.message, SESSION) ?? []);

const ok = <T>(value: T) => Promise.resolve({ ok: true as const, value });

/** A source that plays the batch: its history pages, what it sends live, how it is followed, and the answers it got. */
function fakeSource(pages: Record<string, { entries: unknown[]; before: string | null }> = { newest: { entries: [], before: null } }) {
  const followed: (number | null)[] = [];
  const answers: Answering[] = [];
  let on: SessionEvents | undefined;
  let answer: (a: Answering) => Promise<{ ok: true; value: unknown } | { ok: false; error: string }> = () => ok(undefined);
  const source: LocalSource = {
    connect: client => connectLocal(source, SESSION, client),
    history: before => ok({ page: pages[before ?? "newest"] as unknown as HistoryPage, seq: 0 }),
    prompt: () => ok("prompted"),
    cancel: () => ok("cancelled"),
    answer: a => {
      answers.push(a);
      return answer(a);
    },
    mode: m => ok(m),
    reload: () => ok(undefined),
    stop: () => ok(undefined),
    remoteControl: null,
    href: id => id,
    follow: (after, events) => {
      followed.push(after);
      on = events;
      return () => (on = undefined);
    },
  };
  /** Sends the batch's messages from index `from` to `to` (not included). */
  const send = (from: number, to: number) => BATCH.slice(from, to).forEach(m => on?.message(m.seq, m.message));
  return {
    source,
    followed,
    answers,
    send,
    events: () => on,
    refuse: (error: string) => (answer = () => Promise.resolve({ ok: false, error })),
    accept: () => (answer = () => ok(undefined)),
    /** Holds the next answer until the test settles it. */
    hold: () => {
      let settle: (r: Done<unknown>) => void = () => {};
      answer = () => new Promise(r => (settle = r));
      return (r: Done<unknown>) => settle(r);
    },
  };
}

/** A client that keeps what it hears; permission prompts wait until the test answers them. */
function fakeClient() {
  const heard: SessionNotification[] = [];
  const asked: { request: RequestPermissionRequest; signal: AbortSignal; answer: (r: RequestPermissionResponse) => void }[] = [];
  const answered: { ok: boolean }[] = [];
  const taken: [string, string | null][] = [];
  const states: State[] = [];
  const refusals: string[] = [];
  let resets = 0;
  const client: SessionClient = {
    sessionUpdate: n => heard.push(n),
    requestPermission: (request, signal) => new Promise(answer => asked.push({ request, signal, answer })),
    state: s => states.push(s),
    live: () => {},
    reset: () => (resets += 1),
    answered: r => answered.push(r),
    taken: (request, by) => taken.push([request, by]),
    words: { offline: "offline", hubRefused: status => `refused ${status}` },
    refused: error => refusals.push(error),
  };
  return { client, heard, asked, answered, taken, states, refusals, resets: () => resets };
}

const folded = (ns: SessionNotification[]) => fold(ns.map(n => stepOfNotification(n, SESSION)));

const TITLE = "Run ls";
/** The person picking "Allow". */
const ALLOW: RequestPermissionResponse = { outcome: { outcome: "selected", optionId: "allow" } };

const permission = (id: string, extra: Partial<OpenRequest> = {}): OpenRequest => ({
  id,
  kind: "permission",
  title: TITLE,
  at: "2026-12-23T10:00:00Z",
  options: [{ optionId: "allow", name: "Allow", kind: "allow_once" }],
  ...extra,
});
const stateWith = (requests: OpenRequest[]) => ({ session: {}, requests }) as unknown as State;
const tick = () => new Promise(r => setTimeout(r, 0));

describe("the session over a local source", () => {
  it("answers the history pages and follows what comes live after the newest", async () => {
    const entry = { update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "hi" } } };
    const fake = fakeSource({ newest: { entries: [entry], before: "p1" }, p1: { entries: [entry, entry], before: null } });
    const c = fakeClient();
    const { agent } = connectLocal(fake.source, SESSION, c.client);
    const newest = await agent.load(null);
    expect(newest).toEqual({ ok: true, value: { updates: [{ sessionId: SESSION, update: entry.update }], before: "p1", unconfirmed: [] } });
    const older = await agent.load("p1");
    expect(older.ok && older.value.updates).toHaveLength(2);
    expect(fake.followed).toEqual([0]);
  });

  it("hears the batch as reading it once does, and loses and doubles nothing when the source sends again what it sent", async () => {
    const fake = fakeSource();
    const c = fakeClient();
    await connectLocal(fake.source, SESSION, c.client).agent.load(null);
    fake.send(0, 4);
    // A reconnect that went on from too early: the source sends the last two again, then the rest.
    fake.send(2, BATCH.length);
    expect(folded(c.heard)).toEqual(folded(NOTIFICATIONS));
  });

  it("follows again after a new read of the newest page, and nothing once closed", async () => {
    const fake = fakeSource();
    const c = fakeClient();
    const conn = connectLocal(fake.source, SESSION, c.client);
    await conn.agent.load(null);
    fake.events()?.reload();
    expect(c.resets()).toBe(1);
    await conn.agent.load(null);
    expect(fake.followed).toEqual([0, 0]);
    conn.close();
    fake.send(0, BATCH.length);
    expect(c.heard).toEqual([]);
  });

  it("prompts, cancels and sets the mode through the source", async () => {
    const { agent } = connectLocal(fakeSource().source, SESSION, fakeClient().client);
    expect(await agent.prompt(promptOf("hello"))).toEqual({ ok: true, value: "prompted" });
    expect(await agent.cancel()).toEqual({ ok: true, value: "cancelled" });
    expect(await agent.setMode("plan")).toEqual({ ok: true, value: "plan" });
  });

  it("says when the history can't be read", async () => {
    const fake = fakeSource();
    fake.source.history = () => Promise.resolve({ ok: false, error: "offline" });
    const r = await connectLocal(fake.source, SESSION, fakeClient().client).agent.load(null);
    expect(r).toEqual({ ok: false, error: "offline" });
    expect(fake.followed).toEqual([]);
  });
});

describe("permission prompts over the seam", () => {
  it("asks each open permission once and sends the option picked to the session", async () => {
    const fake = fakeSource();
    const c = fakeClient();
    await connectLocal(fake.source, SESSION, c.client).agent.load(null);
    fake.events()?.state(stateWith([permission("r1"), { ...permission("q1"), kind: "question" }]));
    fake.events()?.state(stateWith([permission("r1")]));
    expect(c.asked.map(a => a.request.toolCall.title)).toEqual([TITLE]);
    expect(c.states).toHaveLength(2);
    c.asked[0]!.answer(ALLOW);
    await tick();
    expect(fake.answers).toEqual([{ request: "r1", option: "allow" }]);
    expect(c.answered).toEqual([{ ok: true, value: undefined }]);
    expect(c.asked[0]!.signal.aborted).toBe(true);
    fake.events()?.state(stateWith([permission("r1")]));
    expect(c.asked).toHaveLength(1);
  });

  it("withdraws a prompt answered elsewhere or gone, and sends nothing for it", async () => {
    const fake = fakeSource();
    const c = fakeClient();
    const conn = connectLocal(fake.source, SESSION, c.client);
    await conn.agent.load(null);
    fake.events()?.state(stateWith([permission("r1"), permission("r2")]));
    fake.events()?.state(stateWith([permission("r1", { answeredBy: "marcel" })]));
    expect(c.asked.map(a => a.signal.aborted)).toEqual([true, true]);
    c.asked[0]!.answer(ALLOW);
    c.asked[1]!.answer({ outcome: { outcome: "cancelled" } });
    await tick();
    expect(fake.answers).toEqual([]);
    fake.events()?.state(stateWith([permission("r3")]));
    conn.close();
    expect(c.asked[2]!.signal.aborted).toBe(true);
  });
});

describe("answers to permission prompts", () => {
  it("tells the client when the session refuses the answer, and asks again while the session still waits on it", async () => {
    const fake = fakeSource();
    const c = fakeClient();
    await connectLocal(fake.source, SESSION, c.client).agent.load(null);
    fake.refuse("network down");
    fake.events()?.state(stateWith([permission("r1")]));
    c.asked[0]!.answer(ALLOW);
    await tick();
    expect(c.answered).toEqual([{ ok: false, error: "network down" }]);
    expect(c.asked.map(a => a.request._meta)).toEqual([{ spanwire: { request: "r1" } }, { spanwire: { request: "r1" } }]);
    expect(c.asked.map(a => a.signal.aborted)).toEqual([true, false]);
    fake.accept();
    c.asked[1]!.answer(ALLOW);
    await tick();
    expect(c.answered.at(-1)).toEqual({ ok: true, value: undefined });
    expect(fake.answers).toHaveLength(2);
    fake.events()?.state(stateWith([permission("r1")]));
    expect(c.asked).toHaveLength(2);
  });

  it("doesn't ask again for a refused answer once the session no longer waits on it", async () => {
    const fake = fakeSource();
    const c = fakeClient();
    await connectLocal(fake.source, SESSION, c.client).agent.load(null);
    const refuse = fake.hold();
    fake.events()?.state(stateWith([permission("r1")]));
    c.asked[0]!.answer(ALLOW);
    await tick();
    fake.events()?.state(stateWith([permission("r1", { answeredBy: "marcel" })]));
    refuse({ ok: false, error: "already answered" });
    await tick();
    expect(c.answered).toEqual([{ ok: false, error: "already answered" }]);
    expect(c.asked).toHaveLength(1);
  });

  it("withdraws a prompt another client answered as soon as the hub says who, and doesn't ask it again from an older state", async () => {
    const fake = fakeSource();
    const c = fakeClient();
    await connectLocal(fake.source, SESSION, c.client).agent.load(null);
    fake.events()?.state(stateWith([permission("r1"), permission("r2")]));
    fake.events()?.answered("r1", "bea");
    expect(c.asked.map(a => a.signal.aborted)).toEqual([true, false]);
    expect(c.taken).toEqual([["r1", "bea"]]);
    fake.events()?.state(stateWith([permission("r1"), permission("r2")]));
    expect(c.asked).toHaveLength(2);
    c.asked[0]!.answer(ALLOW);
    await tick();
    expect(fake.answers).toEqual([]);
  });

  it("names the request's tool call when the station said which, and makes one up when not", () => {
    expect(permissionOf(permission("r1", { toolCall: { toolCallId: "t7", kind: "execute" } }), SESSION).toolCall).toEqual({
      toolCallId: "t7",
      kind: "execute",
      title: TITLE,
    });
    expect(permissionOf(permission("r1"), SESSION)).toMatchObject({ toolCall: { toolCallId: "request-r1" }, _meta: { spanwire: { request: "r1" } } });
  });
});

describe("relayed messages as ACP notifications", () => {
  it("takes session/updates only, and keeps a subagent's own session id", () => {
    expect(notificationOf({ method: "session/prompt" }, SESSION)).toBeNull();
    const method = "session/update";
    expect(notificationOf({ method, params: { update: {} } }, SESSION)).toBeNull();
    const update = { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "x" } };
    expect(notificationOf({ method, params: { update } }, SESSION)).toEqual({ sessionId: SESSION, update });
    const child = notificationOf({ method, params: { sessionId: "child", update } }, SESSION)!;
    expect(stepOfNotification(child, SESSION)).toEqual({ update, of: "child" });
  });
});
