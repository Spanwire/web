// Permission prompts over a hub session's connection (Spanwire/web #16, ADR 0055): answered over ACP, done once the session no longer waits.
import { afterEach, describe, expect, it, vi } from "vitest";
import { ALLOW, ASK, PERMISSION, connected, pause, state, until } from "./acp-client-setup";

const PERMIT = "session/request_permission";

afterEach(() => vi.unstubAllGlobals());

describe("permission prompts", () => {
  it("sends the option picked over ACP, and is done once the state no longer waits", async () => {
    const { hub, c } = await connected();
    hub.stream("session", state([PERMISSION]));
    const answer = hub.last().client.request(PERMIT, ASK);
    await until(() => c.asked.length);
    c.asked[0]!.answer(ALLOW);
    expect(await answer).toEqual(ALLOW);
    hub.stream("session", state([PERMISSION]));
    expect([c.asked[0]!.signal.aborted, c.told.answered]).toEqual([false, 0]);
    hub.stream("session", state([]));
    expect([c.asked[0]!.signal.aborted, c.told.answered]).toEqual([true, 1]);
  });

  it("is done as soon as the stream says who answered", async () => {
    const { hub, c } = await connected();
    hub.stream("session", state([PERMISSION]));
    hub.last().client.request(PERMIT, ASK);
    await until(() => c.asked.length);
    c.asked[0]!.answer(ALLOW);
    await pause();
    hub.stream("answered", { requestId: 7, answeredBy: "me" });
    expect([c.asked[0]!.signal.aborted, c.told.answered]).toEqual([true, 1]);
  });

  it("is withdrawn when the hub cancels it, and replaced when the hub asks it again", async () => {
    const { hub, c } = await connected();
    const stop = new AbortController();
    hub
      .last()
      .client.request(PERMIT, ASK, { cancellationSignal: stop.signal, stopWaitingOnCancel: true })
      .catch(() => {});
    await until(() => c.asked.length);
    stop.abort();
    await until(() => c.asked[0]!.signal.aborted);
    hub
      .last()
      .client.request(PERMIT, ASK)
      .catch(() => {});
    hub
      .last()
      .client.request(PERMIT, ASK)
      .catch(() => {});
    await until(() => c.asked.length === 3);
    expect(c.asked.map(a => a.signal.aborted)).toEqual([true, true, false]);
    expect(c.told.answered).toBe(0);
  });
});
