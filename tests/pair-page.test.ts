// The Pair page's hook (#398, Spanwire ADR 0080): the code read in any case with or without the dash, what the station reports and the
// organizations it may go to, approving with a name and an owner, refusing, and how each refusal of the hub's ends the page.
import { afterEach, describe, expect, it, vi } from "vitest";
import { addedText, approvePairing, codeOf, firstStep, msUntil, pairHref, readPairing, refusePairing } from "@/app/pair/pair";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

afterEach(() => vi.unstubAllGlobals());

const ORGS = {
  organizations: [
    { id: "o1", name: "Acme", role: "admin" },
    { id: "o2", name: "Other", role: "member" },
  ],
};

const PAIRING = {
  userCode: "WXZB-HJKT",
  expiresAt: "2026-12-23T12:10:00.000Z",
  name: "build-box",
  hostname: "build-box.local",
  os: "linux",
  version: "0.9.0",
  roots: ["/srv/work"],
  startDir: "/srv/work",
  boundary: "connected",
};

describe("a pairing code", () => {
  it("is read in any case, with or without the dash or spaces, as XXXX-XXXX", () => {
    expect(codeOf("wxzb-hjkt")).toBe("WXZB-HJKT");
    expect(codeOf(" WXZBHJKT ")).toBe("WXZB-HJKT");
    expect(codeOf("wx zb hj kt")).toBe("WXZB-HJKT");
  });

  it("is refused here when it can't be one: too short, too long, or a letter the codes never use", () => {
    expect(codeOf("WXZB-HJK")).toBeNull();
    expect(codeOf("WXZB-HJKTG")).toBeNull();
    expect(codeOf("WXZB-HJKA")).toBeNull();
    expect(codeOf("WXZB-HJK1")).toBeNull();
    expect(codeOf("")).toBeNull();
  });

  it("goes into the address, so signing in comes back to it", () => {
    expect(pairHref("WXZB-HJKT")).toBe("/pair?code=WXZB-HJKT");
  });

  it("from the address is read at once, a bad one shown in the field, none leaves the field empty", () => {
    expect(firstStep("wxzbhjkt")).toEqual({ step: "reading", code: "WXZB-HJKT" });
    expect(firstStep("hello")).toEqual({ step: "enter", typed: "hello", shape: true });
    expect(firstStep(null)).toEqual({ step: "enter", typed: "", shape: false });
  });
});

describe("a pairing code's time", () => {
  it("runs out at its time, never before now", () => {
    expect(msUntil(PAIRING.expiresAt, Date.parse("2026-12-23T12:09:00.000Z"))).toBe(60_000);
    expect(msUntil(PAIRING.expiresAt, Date.parse("2026-12-23T12:11:00.000Z"))).toBe(0);
  });
});

describe("reading a pairing", () => {
  it("reads what the station reports, and the organizations the person is an admin of", async () => {
    const asked = hub([200, PAIRING], [200, ORGS], [200, { handle: "marcel" }]);
    expect(await readPairing("WXZB-HJKT")).toEqual({
      step: "asking",
      code: "WXZB-HJKT",
      pairing: PAIRING,
      orgs: [{ id: "o1", name: "Acme" }],
      handle: "marcel",
    });
    expect(asked.map(a => a.slice(0, 2))).toEqual([
      ["GET", "/api/v1/pairings/WXZB-HJKT"],
      ["GET", "/api/v1/organizations"],
      ["GET", "/api/v1/me"],
    ]);
  });

  it("says so when no station waits with the code, after too many tries, signed out, or on another refusal", async () => {
    hub([404, { error: "no station waits with that code", code: "not_found" }], [200, { organizations: [] }]);
    expect(await readPairing("WXZB-HJKT")).toEqual({ step: "gone" });
    hub([429, { error: "too many codes", code: "limited" }], [200, { organizations: [] }]);
    expect(await readPairing("WXZB-HJKT")).toEqual({ step: "limited" });
    hub([401, { error: "no session", code: "unauthorized" }], [401, {}]);
    expect(await readPairing("WXZB-HJKT")).toEqual({ step: "signedOut" });
    hub([403, { error: "not with an API token", code: "forbidden" }], [200, { organizations: [] }]);
    expect(await readPairing("WXZB-HJKT")).toEqual({ step: "failed", refusal: { status: 403, error: "not with an API token", code: "forbidden" } });
  });
});

/** The step after approving `name`, said to @marcel. */
const added = (name: string) => ({ ok: true, next: { step: "added", station: { id: "s1", name }, handle: "marcel" } });

describe("approving a pairing", () => {
  it("approves with the name and owner given, or the station's own name and the person without them", async () => {
    const station = { id: "s1", name: "builder", owner: { kind: "org", id: "o1", name: "Acme" } };
    const asked = hub([201, { station }], [201, { station: { ...station, name: "build-box" } }]);
    expect(await approvePairing("WXZB-HJKT", " builder ", "o1", "marcel")).toEqual(added("builder"));
    expect(await approvePairing("WXZB-HJKT", "  ", "", "marcel")).toEqual(added("build-box"));
    expect(asked).toEqual([
      ["POST", "/api/v1/pairings/WXZB-HJKT/approve", { name: "builder", orgId: "o1" }],
      ["POST", "/api/v1/pairings/WXZB-HJKT/approve", {}],
    ]);
  });
});

describe("a refused approval", () => {
  it("keeps the form on a name that is taken, and ends on a code that ran out or too many tries", async () => {
    hub(
      [409, { error: "a station of that name exists", code: "conflict" }],
      [404, { error: "gone", code: "not_found" }],
      [429, { error: "slow", code: "limited" }],
    );
    expect(await approvePairing("WXZB-HJKT", "builder", "", "marcel")).toEqual({
      ok: false,
      refusal: { status: 409, error: "a station of that name exists", code: "conflict" },
    });
    expect(await approvePairing("WXZB-HJKT", "builder", "", "marcel")).toEqual({ ok: true, next: { step: "gone" } });
    expect(await approvePairing("WXZB-HJKT", "builder", "", "marcel")).toEqual({ ok: true, next: { step: "limited" } });
  });
});

describe("refusing a pairing", () => {
  it("refuses, and says so when the code was gone", async () => {
    const asked = hub([200, { refused: true }], [404, { error: "gone", code: "not_found" }], [400, { error: "bad", code: "invalid_input" }]);
    expect(await refusePairing("WXZB-HJKT")).toEqual({ ok: true, next: { step: "refused" } });
    expect(await refusePairing("WXZB-HJKT")).toEqual({ ok: true, next: { step: "gone" } });
    expect(await refusePairing("WXZB-HJKT")).toEqual({ ok: false, refusal: { status: 400, error: "bad", code: "invalid_input" } });
    expect(asked[0]).toEqual(["POST", "/api/v1/pairings/WXZB-HJKT/refuse", undefined]);
  });
});

describe("the message after Approve", () => {
  const t = copyFor("en").pair;

  it("names whom to confirm on the station's terminal", () => {
    expect(addedText(t, "marcel")).toBe("Added. On the station's terminal, confirm that @marcel approved it; then it finishes installing.");
  });

  it("never shows a bare @ when the handle is unknown", async () => {
    expect(addedText(t, "")).toBe(t.addedNoHandle);
    expect(addedText(t, "  ")).toBe(t.addedNoHandle);
    expect(addedText(copyFor("de").pair, "")).not.toContain("@");
    hub([200, PAIRING], [200, ORGS], [500, { error: "down", code: "internal" }]);
    const read = await readPairing("WXZB-HJKT");
    expect(read.step === "asking" && addedText(t, read.handle)).toBe(t.addedNoHandle);
  });
});
