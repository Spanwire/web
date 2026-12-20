// What this machine's stations hold for the person's approval (door protocol 3, #378): read from the door's pending frames, shown uncut with
// what could hide text made visible, answered over the door and never through the hub.
import { describe, expect, it, vi } from "vitest";
import { answerHeld, heldOf, visible } from "@/app/sessions/local-approve";
import { localStationsOf, type DoorStation, type Held } from "@/client/local";
import { copyFor } from "@/components/copy";
import { sideLists } from "@/components/shell/side-lists";
import { isSteady, STEADY_MS } from "@/app/sessions/use-steady";
import { fakeDoor } from "./fake-door";
import { fixture } from "./fake-station";

type Request = { action: string; args: Record<string, unknown> };
const T = copyFor("en");
const HELLO = fixture<DoorStation["hello"]>("local/hello.json");
const PENDING = fixture<Held>("local/pending.json");
const SEARCH = fixture<Held>("local/pending-search.json");
const APPROVE = fixture<Request>("local/request-approve.json");
const REFUSE = fixture<Request>("local/request-refuse.json");
const APPROVED = fixture<{ ok: boolean; result: unknown }>("local/response-approve.json");

const doorOf = (over: Partial<DoorStation>): DoorStation => ({ hello: HELLO, sessions: [], pending: [PENDING, SEARCH], error: null, ...over }) as DoorStation;

describe("what a station holds for approval", () => {
  it("comes from the door's pending list, with whether the station approves at all", () => {
    const [apple] = localStationsOf({ apple: doorOf({}) });
    expect(apple!.held).toEqual([PENDING, SEARCH]);
    expect(apple!.approves).toBe(true);
    const [old] = localStationsOf({ old: doorOf({ hello: { ...HELLO!, protocol: 2, approve: undefined }, pending: undefined }) });
    expect(old!.held).toEqual([]);
    expect(old!.approves).toBe(false);
  });

  it("is listed per open door, and stands under Needs you with its agent, linked to the Held list", () => {
    const doors = localStationsOf({ apple: doorOf({}), shut: doorOf({ hello: null, error: "gone" }) });
    expect(heldOf(doors).map(h => [h.station, h.held.id])).toEqual([
      ["apple", PENDING.id],
      ["apple", SEARCH.id],
    ]);
    expect(heldOf(null)).toEqual([]);
    const needsYou = sideLists([], [], [], T, doors).groups.needsYou;
    expect(needsYou.slice(0, 2).map(x => [x.name, x.href, x.local, x.mark])).toEqual([
      [T.sessions.heldNeedsYou.replace("{agent}", PENDING.agent), "/sessions#held", true, "waits"],
      [T.sessions.heldNeedsYou.replace("{agent}", SEARCH.agent), "/sessions#held", true, "waits"],
    ]);
  });
});

describe("answering a held request", () => {
  it("goes to its station's door as the wire's approve or refuse, and nothing of the hub", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { bridge, asked } = fakeDoor(APPROVED);
    expect(await answerHeld("apple", PENDING.id, true, bridge)).toEqual({ ok: true, value: null });
    await answerHeld("apple", PENDING.id, false, bridge);
    expect(asked).toEqual([
      { station: "apple", action: APPROVE.action, args: APPROVE.args },
      { station: "apple", action: REFUSE.action, args: REFUSE.args },
    ]);
    expect(fetch).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("says why when it was settled already", async () => {
    expect(await answerHeld("apple", PENDING.id, true, fakeDoor({ ok: false, error: "settled already" }).bridge)).toEqual({
      ok: false,
      error: "settled already",
    });
  });
});

describe("the text the person approves", () => {
  it("is shown as it is, line breaks and tabs included", () => {
    expect(visible("caf" + String.fromCodePoint(0xe9) + " ok")).toEqual([{ text: "caf" + String.fromCodePoint(0xe9) + " ok" }]);
    expect(visible(PENDING.text)).toEqual([{ text: PENDING.text }]);
    expect(visible("a\tb")).toEqual([{ text: "a\tb" }]);
    expect(visible("")).toEqual([]);
  });

  it("shows every character that could hide or reorder text as its code point", () => {
    const tags = [0xe0069, 0xe0067].map(cp => String.fromCodePoint(cp)).join("");
    expect(visible(`ok${tags}`)).toEqual([{ text: "ok" }, { text: "U+E0069", hidden: true }, { text: "U+E0067", hidden: true }]);
    expect(visible("pay ‮evil‬ now")).toEqual([
      { text: "pay " },
      { text: "U+202E", hidden: true },
      { text: "evil" },
      { text: "U+202C", hidden: true },
      { text: " now" },
    ]);
    // controls, bidirectional marks and overrides, the soft hyphen, Hangul fillers, variation selectors, separators, tag characters
    for (const c of [
      0x0000, 0x001b, 0x007f, 0x0085, 0x000d, 0x00ad, 0x061c, 0x115f, 0x1160, 0x200b, 0x200f, 0x2028, 0x2029, 0x202a, 0x202e, 0x2060, 0x2066, 0x3164, 0xfe00,
      0xfe0f, 0xfeff, 0xffa0, 0xfffc, 0xe0001, 0xe0041, 0xe007f, 0xe0100,
    ].map(cp => String.fromCodePoint(cp))) {
      expect(visible(`a${c}b`)[1]).toEqual({ text: `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`, hidden: true });
    }
  });
});

describe("a click on the held list", () => {
  it("counts only once the list held still: a row settled elsewhere moves the next one under the pointer", () => {
    expect(isSteady(1000, 1000)).toBe(false);
    expect(isSteady(1000, 1000 + STEADY_MS - 1)).toBe(false);
    expect(isSteady(1000, 1000 + STEADY_MS)).toBe(true);
  });
});
