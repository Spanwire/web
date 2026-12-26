// A session of one of this machine's stations, read and steered over its local door through the app's bridge (#320, ADR 0065): the same
// SessionSource the hub's sessions have, so the same page shows it. Fed with the wire's local fixtures: what goes to the door is what the
// station expects, and what comes from it reaches the page; nothing goes to the hub.
import { describe, expect, it } from "vitest";
import { localSession, type Bridge, type Relayed } from "@/app/sessions/[station]/[session]/local-source";
import type { State } from "@/app/sessions/[station]/[session]/session-connection";
import type { DoorStation } from "@/client/local";
import { promptOf } from "@/app/sessions/[station]/[session]/prompt";
import { fixture, PERMISSION_ID, QUESTION_ID } from "./fake-station";

type Frame = { ok?: boolean; result?: unknown; error?: string };
type Request = { action: string; args: Record<string, unknown> };

const STATION = "devbox";
const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
const HELLO = fixture<NonNullable<DoorStation["hello"]>>("local/hello.json");
const SESSIONS = fixture<{ snapshot: { sessions: NonNullable<DoorStation["sessions"]> } }>("local/sessions.json").snapshot.sessions;
const ACP = fixture<{ messages: { sessionId: string; seq: number; message: Relayed }[] }>("local/acp.json").messages;
const args = (name: string) => fixture<Request>(`local/${name}.json`).args;
const response = (name: string) => fixture<Frame>(`local/${name}.json`);

/** The app's bridge with one station: its door answers each action with `answers[action]` and records what it was asked. */
function fakeBridge(answers: Record<string, Frame> = {}) {
  const asked: Request[] = [];
  const listeners = new Map<string, Set<(detail: unknown) => void>>();
  const stations: Record<string, DoorStation> = { [STATION]: { hello: { ...HELLO, name: STATION, boundary: "local" }, sessions: SESSIONS, error: null } };
  const bridge: Bridge = {
    stations: () => stations,
    request: async (station, action, a) => {
      expect(station).toBe(STATION);
      asked.push({ action, args: a });
      return answers[action] ?? { ok: true, result: null };
    },
    listen: (event, on) => {
      const set = listeners.get(event) ?? new Set();
      listeners.set(event, set.add(on));
      return () => set.delete(on);
    },
  };
  const emit = (event: string, detail: unknown) => listeners.get(event)?.forEach(on => on(detail));
  return { bridge, asked, emit, listening: () => [...listeners.values()].reduce((n, s) => n + s.size, 0) };
}

/** What an ACP message sent to the door is, with Spanwire's own request id (`sw-<uuid>`) left out. */
const withoutOwnId = (a: Record<string, unknown>) => {
  const { id, ...message } = a.message as { id?: unknown };
  expect(id).toMatch(/^sw-[0-9a-f-]{36}$/);
  return { ...a, message };
};

/** Follows the source from `after`, collecting what it tells. */
function follow(source: ReturnType<typeof localSession>, after: number | null) {
  const told = { states: [] as State[], messages: [] as number[], reloads: 0, live: [] as string[], refused: [] as string[] };
  const events = {
    state: (s: State) => told.states.push(s),
    message: (seq: number) => told.messages.push(seq),
    answered: () => {},
    reload: () => (told.reloads += 1),
    refused: (error: string) => told.refused.push(error),
  };
  const stop = source.follow(after, events, s => told.live.push(s));
  return { told, stop };
}

const ACP_EVENT = "spanwire:acp";
const LOCAL_EVENT = "spanwire:local";
const HISTORY = "request-history";
const ALLOW_ONCE = "allow-once";

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

describe("a local station's session", () => {
  it("prompts, cancels, switches the mode and reloads with the messages the station expects", async () => {
    const door = fakeBridge();
    const source = localSession(STATION, SESSION, door.bridge);
    await source.prompt(promptOf("Also run the linter before you push."));
    await source.cancel();
    await source.mode("plan");
    await source.reload();
    await source.stop();
    expect(door.asked.map(r => r.action)).toEqual(["acp", "acp", "acp", "reload", "stop"]);
    expect(withoutOwnId(door.asked[0].args)).toEqual(withoutOwnId(args("request-acp-prompt")));
    expect(door.asked[1].args).toEqual({ sessionId: SESSION, message: { jsonrpc: "2.0", method: "session/cancel", params: { sessionId: SESSION } } });
    expect(withoutOwnId(door.asked[2].args)).toEqual({
      sessionId: SESSION,
      message: { jsonrpc: "2.0", method: "session/set_mode", params: { sessionId: SESSION, modeId: "plan" } },
    });
    expect(door.asked[3].args).toEqual(args("request-reload"));
    expect(door.asked[4].args).toEqual(args("request-stop"));
  });

  it("answers a permission it waits on, and says when the door refuses because someone answered first", async () => {
    const door = fakeBridge();
    const answering = localSession(STATION, SESSION, door.bridge);
    expect(await answering.answer({ request: PERMISSION_ID, option: ALLOW_ONCE })).toEqual({ ok: true, value: null });
    expect(door.asked[0]).toEqual({ action: "acp", args: args("request-acp-answer-permission") });

    const refused = localSession(STATION, SESSION, fakeBridge({ acp: response("response-answered") }).bridge);
    expect(await refused.answer({ request: PERMISSION_ID, option: ALLOW_ONCE })).toEqual({
      ok: false,
      error: `refused: the request ${PERMISSION_ID} was answered already`,
    });
    expect(await refused.answer({ request: QUESTION_ID, option: ALLOW_ONCE })).toEqual({ ok: false, error: `the request ${QUESTION_ID} isn't open` });
  });

  it("reads the history from the door, with the seq the live part goes on after", async () => {
    const door = fakeBridge({ history: response("response-history") });
    const r = await localSession(STATION, SESSION, door.bridge).history(null);
    expect(door.asked[0].args).toEqual(args(HISTORY));
    const page = (response("response-history").result as { entries: unknown[] }).entries;
    expect(r).toEqual({ ok: true, value: { page: { entries: page, before: "48213" }, seq: 14 } });
    await localSession(STATION, SESSION, door.bridge).history("48213");
    expect(door.asked[1].args).toEqual({ ...args(HISTORY), before: 48213 });
  });
});

describe("following a local station's session", () => {
  it("follows the session: its state from the door, its messages as they are relayed, after a replay from where the page is", async () => {
    const door = fakeBridge({ replay: response("response-replay") });
    const { told, stop } = follow(localSession(STATION, SESSION, door.bridge), 41);
    expect(told.states[0].session).toMatchObject({ sessionId: SESSION, station: STATION, stationId: STATION, stationOnline: true, state: "needs_you" });
    expect(told.states[0].requests.map(q => q.id)).toEqual([PERMISSION_ID]);
    await settle();
    expect(door.asked).toEqual([{ action: "replay", args: args("request-replay") }]);
    expect(told.live).toEqual(["connecting", "live"]);
    expect(told.reloads).toBe(0);

    door.emit(ACP_EVENT, { station: "other", messages: ACP });
    door.emit(ACP_EVENT, { station: STATION, messages: ACP.map(m => ({ ...m, sessionId: "another" })) });
    door.emit(ACP_EVENT, { station: STATION, messages: ACP });
    expect(told.messages).toEqual(ACP.map(m => m.seq));
    door.emit(LOCAL_EVENT, {});
    expect(told.states.length).toBeGreaterThan(1);
    stop();
    expect(door.listening()).toBe(0);
  });

  it("notes a permission prompt as it comes, with its options, until it is answered", async () => {
    const door = fakeBridge();
    const source = localSession(STATION, SESSION, door.bridge);
    const { told } = follow(source, null);
    const options = [{ optionId: ALLOW_ONCE, name: "Allow", kind: "allow_once" }];
    const ask = { jsonrpc: "2.0", id: 9, method: "session/request_permission", params: { sessionId: SESSION, toolCall: { title: "rm -rf build" }, options } };
    door.emit(ACP_EVENT, { station: STATION, messages: [{ sessionId: SESSION, seq: 99, message: ask }] });
    expect(told.states.at(-1)?.requests).toContainEqual(expect.objectContaining({ id: 9, kind: "permission", title: "rm -rf build", options }));
    expect(await source.answer({ request: "9", option: ALLOW_ONCE })).toMatchObject({ ok: true });
    door.emit(LOCAL_EVENT, {});
    expect(told.states.at(-1)?.requests.map(q => q.id)).toEqual([PERMISSION_ID]);
    // Relayed again (a replay after a reconnect), an answered request stays answered.
    door.emit(ACP_EVENT, { station: STATION, messages: [{ sessionId: SESSION, seq: 99, message: ask }] });
    door.emit(LOCAL_EVENT, {});
    expect(told.states.at(-1)?.requests.map(q => q.id)).toEqual([PERMISSION_ID]);
  });

  it("reads the history again when the door no longer keeps what came after the page", async () => {
    const door = fakeBridge({ replay: { ok: true, result: { oldestSeq: 30 } } });
    const { told } = follow(localSession(STATION, SESSION, door.bridge), 20);
    await settle();
    expect(told.reloads).toBe(1);
  });

  it("goes on from the session's last seq when followed from now, and is lost when the door doesn't answer", async () => {
    const door = fakeBridge({ replay: { ok: false, error: "the door is not open" } });
    const { told } = follow(localSession(STATION, SESSION, door.bridge), null);
    await settle();
    expect(door.asked[0].args).toEqual({ sessionId: SESSION, afterSeq: 14 });
    expect(told.live).toEqual(["connecting", "lost"]);
  });

  it("says when the agent refuses a prompt sent from here, and nothing for another's error", async () => {
    const door = fakeBridge();
    const source = localSession(STATION, SESSION, door.bridge);
    const { told } = follow(source, 41);
    await source.prompt(promptOf("hello"));
    const id = (door.asked.at(-1)!.args.message as { id: string }).id;
    const refusal = (answers: string) => ({ sessionId: SESSION, seq: 42, message: { id: answers, error: { message: "Invalid params" } } });
    door.emit(ACP_EVENT, { station: STATION, messages: [refusal("sw-other"), refusal(id), refusal(id)] });
    expect(told.refused).toEqual(["Invalid params"]);
  });
});
