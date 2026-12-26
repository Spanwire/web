// A page's live stream that comes back (#55): while the hub restarts its proxy answers 502, an EventSource closes itself and never tries
// again, and the hub client asks /health after a wait that grows to 30 s and opens the stream again. An answer that is final — signed out,
// not found — still ends as "lost".
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { follow, type StreamState } from "@/client/hub";
import { hub } from "./fake-hub";

/** The stream the pages follow most. */
const SESSIONS = "/api/live/sessions";
/** The shortest wait between two asks of /health. */
const WAIT = 1000;
/** The longest one. */
const LONGEST = 30_000;
/** An event without data, as the browser sends one for open and for error. */
const NONE = { data: "" };

/** An EventSource a test drives: opened, ended for good as the browser does, or closed by the hub client. */
class FakeSource {
  /** Every one the hub client made. */
  static made: FakeSource[] = [];
  /** As EventSource's: a source that gave up is CLOSED. */
  static readonly CLOSED = 2;
  /** Its listeners by event. */
  readonly listeners = new Map<string, (e: { data: string }) => void>();
  /** Its connection, as EventSource's readyState. */
  readyState = 0;
  /** Whether the hub client closed it. */
  closed = false;
  constructor(readonly url: string) {
    FakeSource.made.push(this);
  }
  /** The one made last. */
  static get last(): FakeSource {
    return FakeSource.made.at(-1)!;
  }
  /** Records a listener. */
  addEventListener(event: string, on: (e: { data: string }) => void) {
    this.listeners.set(event, on);
  }
  /** Closes it. */
  close() {
    this.closed = true;
  }
  /** Opens, as the browser does once the answer is a stream. */
  opens() {
    this.readyState = 1;
    this.listeners.get("open")!(NONE);
  }
  /** Ends for good, as the browser does on an answer that is not a stream: CLOSED, then error. */
  ends() {
    this.readyState = FakeSource.CLOSED;
    this.listeners.get("error")!(NONE);
  }
  /** Sends one of the stream's events. */
  sends(event: string, data: unknown) {
    this.listeners.get(event)!({ data: JSON.stringify(data) });
  }
}

beforeEach(() => {
  FakeSource.made = [];
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("a stream that comes back", () => {
  it("asks /health after a wait that grows, and opens the stream again once the hub answers", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("EventSource", FakeSource);
    const asked = hub([502, undefined], [502, undefined], [200, {}]);
    const states: StreamState[] = [];
    const seen: unknown[] = [];
    const stop = follow(SESSIONS, { sessions: d => seen.push(d) }, {}, s => states.push(s));
    const first = FakeSource.last;
    first.opens();
    expect(states).toEqual(["live"]);
    first.ends();
    expect(states).toEqual(["live", "connecting"]);
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(asked).toEqual([["GET", "/health", undefined]]);
    expect(FakeSource.made).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(WAIT * 2);
    expect(asked).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(WAIT * 4);
    expect(asked).toHaveLength(3);
    const second = FakeSource.last;
    second.opens();
    expect(states).toEqual(["live", "connecting", "live"]);
    second.sends("sessions", { sessions: [] });
    expect(seen).toEqual([{ sessions: [] }]);
    // Once it opened, the waits start again from the beginning at the next loss.
    second.ends();
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(asked).toHaveLength(4);
    expect(FakeSource.made.map(s => s.url)).toEqual([SESSIONS, SESSIONS, SESSIONS]);
    stop();
  });

  it("waits no longer than 30 s between two asks of /health", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("EventSource", FakeSource);
    const asked = hub(...Array.from({ length: 6 }, () => [502, undefined] as [number, unknown]));
    const stop = follow(SESSIONS, {});
    FakeSource.last.ends();
    // The waits are 1, 2, 4, 8 and 16 s: after the fifth ask, 31 s have gone by.
    await vi.advanceTimersByTimeAsync(WAIT * 31);
    expect(asked).toHaveLength(5);
    await vi.advanceTimersByTimeAsync(LONGEST - WAIT);
    expect(asked).toHaveLength(5);
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(asked).toHaveLength(6);
    stop();
  });
});

describe("a stream that is over", () => {
  it("ends as lost when the stream it opened after a healthy hub closes without ever having opened", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("EventSource", FakeSource);
    const asked = hub([200, {}]);
    const states: StreamState[] = [];
    const stop = follow(SESSIONS, {}, {}, s => states.push(s));
    FakeSource.last.ends();
    expect(states).toEqual(["connecting"]);
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(asked).toEqual([["GET", "/health", undefined]]);
    FakeSource.last.ends();
    expect(states).toEqual(["connecting", "lost"]);
    await vi.advanceTimersByTimeAsync(LONGEST * 2);
    expect(FakeSource.made).toHaveLength(2);
    expect(asked).toHaveLength(1);
    stop();
  });

  it("opens nothing more once ended, even in the middle of a wait", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("EventSource", FakeSource);
    const asked = hub([502, undefined], [200, {}]);
    const stop = follow(SESSIONS, {});
    FakeSource.last.ends();
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(asked).toHaveLength(1);
    stop();
    await vi.advanceTimersByTimeAsync(WAIT * 8);
    expect(asked).toHaveLength(1);
    expect(FakeSource.made).toHaveLength(1);
  });
});
