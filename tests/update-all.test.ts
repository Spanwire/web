// Update all (#67): one station after the other, each asked only when the one before isn't running any more, on after a failed or refused
// one; and reading the list again when Spanwire gives up on an update.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StationView } from "@/client/types";
import { nextGiveUp, readFrom, updateEach, watchedList } from "@/app/sessions/station-update";
import { asked, updatable } from "./update-fixture";

const AT = "2026-12-26T10:00:00.000Z";
const BEFORE = "2026-12-20T10:00:00.000Z";
const settle = () => new Promise(resolve => setTimeout(resolve));

/** Update all over `first`, its asks recorded, each answered with `refuse`'s error for its station or AT; `now` changes stations in the list. */
function run(first: StationView[], refuse: Record<string, string> = {}) {
  let stations = first;
  const list = watchedList(first);
  const calls: string[] = [];
  const refused: string[] = [];
  const turns: number[] = [];
  const done = updateEach(
    first.map(s => s.id),
    {
      ...list,
      ask: async id => {
        calls.push(id);
        return refuse[id] ? { ok: false, error: refuse[id] } : { ok: true, value: { askedAt: AT } };
      },
      onTurn: n => turns.push(n),
      onRefused: (s, error) => refused.push(`${s.name}: ${error}`),
    },
  );
  const now = async (...changed: StationView[]) => {
    stations = stations.map(s => changed.find(c => c.id === s.id) ?? s);
    list.changed(stations);
    await settle();
  };
  return { list, calls, refused, turns, done, now };
}

describe("Update all", () => {
  it("asks the next station only when the one before isn't running any more", async () => {
    const r = run([updatable("a"), updatable("b")]);
    await settle();
    expect(r.calls).toEqual(["a"]); // the list doesn't show the update yet: it still counts as running
    await r.now(updatable("a", asked("running", AT)));
    await r.now(updatable("a", asked("running", AT), { online: false }));
    expect(r.calls).toEqual(["a"]);
    await r.now(updatable("a", asked("updated", AT), { update: null }));
    expect(r.calls).toEqual(["a", "b"]);
    await r.now(updatable("b", asked("updated", AT), { update: null }));
    expect(await r.done).toBe(2);
    expect(r.turns).toEqual([1, 2]);
  });

  it("goes on after a failed one, and doesn't take an earlier failure for this one's", async () => {
    const r = run([updatable("a", asked("failed", BEFORE)), updatable("b")]);
    await settle();
    expect(r.calls).toEqual(["a"]);
    await r.now(updatable("a", asked("failed", AT)));
    expect(r.calls).toEqual(["a", "b"]);
    await r.now(updatable("b", asked("updated", AT), { update: null }));
    expect(await r.done).toBe(1);
  });

  it("goes on after a refused one, saying why", async () => {
    const r = run([updatable("a"), updatable("b")], { a: "a is too old", b: "b is too old" });
    expect(await r.done).toBe(0);
    expect(r.calls).toEqual(["a", "b"]);
    expect(r.refused).toEqual(["a: a is too old", "b: b is too old"]);
  });

  it("waits for one that was asked elsewhere, and leaves out one that can't be asked or is gone", async () => {
    const r = run([updatable("a", asked("running", BEFORE)), updatable("b", { blocked: "offline" }), updatable("c")]);
    await settle();
    expect(r.calls).toEqual([]);
    await r.now(updatable("a", asked("updated", BEFORE), { update: null }));
    expect(r.calls).toEqual(["c"]);
    r.list.changed([]);
    expect(await r.done).toBe(0);
  });

  it("asks no further station once the page is left", async () => {
    const r = run([updatable("a"), updatable("b")]);
    await settle();
    r.list.leave();
    await r.now(updatable("a", asked("updated", AT)));
    expect(r.calls).toEqual(["a"]);
  });

  it("asks no further station when the page is left while the hub answers", async () => {
    const r = run([updatable("a"), updatable("b")], { a: "a is too old" });
    r.list.leave();
    await settle();
    expect(r.calls).toEqual(["a"]);
    expect(r.turns).toEqual([1]);
  });
});

describe("reading the list when Spanwire gives up", () => {
  afterEach(() => vi.useRealTimers());

  it("takes the earliest running update", () => {
    const stations = [updatable("a", asked("running", AT)), updatable("b", asked("running", BEFORE)), updatable("c", asked("failed", BEFORE))];
    expect(nextGiveUp(stations)).toBe("2026-12-20T10:10:00.000Z");
    expect(nextGiveUp([updatable("c")])).toBeNull();
  });

  it("reads once it is over, and again until stopped", () => {
    vi.useFakeTimers({ now: Date.parse(AT) });
    const read = vi.fn();
    const stop = readFrom("2026-12-26T10:10:00.000Z", read);
    vi.advanceTimersByTime(10 * 60_000);
    expect(read).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(read).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(15_000);
    expect(read).toHaveBeenCalledTimes(2);
    stop();
    vi.advanceTimersByTime(60_000);
    expect(read).toHaveBeenCalledTimes(2);
  });
});
