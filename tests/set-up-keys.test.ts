// Set-up keys (#77, Spanwire #483): the list with each state and its stations, what an empty list says, the key made and shown once with the
// command that uses it, a refusal, revoking, and the four notifications in English and German.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DisplaySettings } from "next-app-kit-ui";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeKey, revokeKey, setUpCommand, type SetUpKey } from "@/app/set-up-keys/set-up-keys";
import { copyFor } from "@/components/copy";
import { headline } from "@/components/notifications/text";
import { hub } from "./fake-hub";

vi.mock("@/client/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
  return { useRouter: () => router, usePathname: () => "/set-up-keys", useSearchParams: () => new URLSearchParams() };
});

const { KeysList } = await import("@/app/set-up-keys/SetUpKeysView");
const { MadeKeyView, NewKeyForm } = await import("@/app/set-up-keys/NewSetUpKey");
const { RevokeStakes } = await import("@/app/set-up-keys/RevokeSetUpKey");

const EN = copyFor("en").setUpKeys;
const DE = copyFor("de").setUpKeys;
const STATES = Object.keys(EN.states) as SetUpKey["state"][];
const KEY = "swset_abcdef0123456789";
const ORIGIN = "https://spanwire.example";
const noop = () => {};
/** A refusal as the hub words it. */
const REFUSAL = "maxStations must be at most 1000";

const key = (id: string, more: Partial<SetUpKey> = {}): SetUpKey => ({
  id,
  name: `key ${id}`,
  prefix: "abcdef",
  owner: { kind: "person", id: "p1", name: "you" },
  madeBy: "someone",
  state: "active",
  createdAt: "2026-12-01T10:00:00.000Z",
  expiresAt: "2026-12-31T10:00:00.000Z",
  revokedAt: null,
  maxStations: 50,
  added: 3,
  stations: [
    { id: "st-1", name: "build-1", addedAt: "2026-12-02T10:00:00.000Z" },
    { id: "st-2", name: "build-2", addedAt: "2026-12-03T10:00:00.000Z" },
  ],
  ...more,
});

const render = (element: ReturnType<typeof createElement>) =>
  renderToStaticMarkup(createElement(DisplaySettings, { lang: "en", display: { timeZone: "UTC", theme: "light" } } as never, element));
const list = (keys: SetUpKey[], t = EN) => render(createElement(KeysList, { keys, t, onRevoke: noop }));

afterEach(() => vi.unstubAllGlobals());

describe("the list of set-up keys (#77)", () => {
  it.each(STATES)("shows the state %s as its word, in both languages", state => {
    expect(list([key("k1", { state })])).toContain(`>${EN.states[state]}</span>`);
    expect(list([key("k1", { state })], DE)).toContain(`>${DE.states[state]}</span>`);
  });

  it("offers Revoke only for an active key", () => {
    const out = list(STATES.map(state => key(state, { state })));
    expect(out.match(/aria-label="Revoke /g)).toHaveLength(1);
    expect(out).toContain('aria-label="Revoke key active"');
  });

  it("shows the owner, how many stations of how many, who made it and its stations as links", () => {
    const out = list([key("k1")]);
    expect(out).toContain("3 of 50 stations");
    expect(list([key("k1")], DE)).toContain("3 von 50 Stationen");
    expect(out).toContain(">someone<");
    expect(out).toContain('href="/sessions/st-1"');
    expect(out).toContain('href="/sessions/st-2"');
    expect(list([key("k1", { madeBy: null, stations: [] })])).toContain(EN.madeByGone);
    expect(list([key("k1", { stations: [] })])).toContain(EN.noStations);
  });

  it("says what a key is for while there is none", () => {
    expect(list([])).toContain(EN.empty);
    expect(list([], DE)).toContain(DE.empty);
    expect(list([])).not.toContain("<table");
  });
});

describe("making a set-up key (#77)", () => {
  const made = { setUpKey: key("k9", { name: "lab", added: 0, stations: [] }), key: KEY };

  it("posts what the form holds and gives back the key", async () => {
    const calls = hub([201, made]);
    const r = await makeKey({ name: "lab", orgId: "", expiresInDays: 30, maxStations: 50 });
    expect(r).toEqual({ ok: true, value: { name: "lab", key: KEY } });
    expect(calls).toEqual([["POST", "/api/v1/set-up-keys", { name: "lab", expiresInDays: 30, maxStations: 50 }]]);
  });

  it("shows the key once, with the command that uses it and where it belongs", () => {
    const out = render(createElement(MadeKeyView, { made: { name: "lab", key: KEY }, origin: ORIGIN, close: noop, t: EN }));
    expect(setUpCommand(KEY, ORIGIN)).toBe(`STATION_SET_UP_KEY=${KEY} station install --url ${ORIGIN}`);
    expect(out).toMatch(new RegExp(`data-testid="set-up-key"[^>]*>${KEY}</code>`));
    expect(out).toMatch(new RegExp(`data-testid="set-up-command"[^>]*>STATION_SET_UP_KEY=${KEY} station install --url https://spanwire\\.example</code>`));
    expect(out).toContain(EN.shownOnce);
    expect(out).toContain(EN.vault);
    expect(list([made.setUpKey])).not.toContain(KEY);
  });
});

describe("the form of a new set-up key (#77)", () => {
  it("starts the form at 30 days and 50 stations, within the hub's bounds", () => {
    const out = render(createElement(NewKeyForm, { orgs: [], error: null, pending: false, onSubmit: noop, onCancel: noop, t: EN }));
    expect(out).toContain('min="1" max="90" step="1" name="days" value="30"');
    expect(out).toContain('min="1" max="1000" step="1" name="maxStations" value="50"');
    expect(out).not.toContain('name="orgId"');
    const withOrg = render(
      createElement(NewKeyForm, { orgs: [{ id: "o1", name: "Studio" }], error: null, pending: false, onSubmit: noop, onCancel: noop, t: EN }),
    );
    expect(withOrg).toMatch(/<option [^>]*value="o1">Studio<\/option>/);
  });

  it("shows the hub's refusal", async () => {
    hub([422, { error: REFUSAL }]);
    const r = await makeKey({ name: "lab", maxStations: 5000 });
    expect(r).toEqual({ ok: false, error: expect.stringContaining(REFUSAL) as string });
    const error = r.ok ? "" : r.error;
    const out = render(createElement(NewKeyForm, { orgs: [], error, pending: false, onSubmit: noop, onCancel: noop, t: EN }));
    expect(out).toContain('role="alert"');
    expect(out).toContain(REFUSAL);
  });
});

describe("revoking a set-up key (#77)", () => {
  it("deletes it at the hub", async () => {
    const calls = hub([200, { revoked: true, name: "key k1", stillConnected: [] }]);
    expect((await revokeKey("k1")).ok).toBe(true);
    expect(calls).toEqual([["DELETE", "/api/v1/set-up-keys/k1", undefined]]);
  });

  it("says that the stations it added stay connected, and lists them", () => {
    const out = render(createElement(RevokeStakes, { k: key("k1"), t: EN }));
    expect(out).toContain("The stations it added stay connected; revoke each on its own.");
    expect(out).toContain('href="/sessions/st-1" class="hover:underline">build-1</a>');
    expect(out).toContain('href="/sessions/st-2" class="hover:underline">build-2</a>');
    expect(render(createElement(RevokeStakes, { k: key("k1", { stations: [] }), t: EN }))).toContain(EN.revokeNone);
  });
});

describe("the notifications of set-up keys (#77)", () => {
  const [en, de] = [copyFor("en").notifications, copyFor("de").notifications];
  const note = (kind: "set_up_key.create" | "set_up_key.revoke" | "station.set_up" | "station.set_up_again", detail: string | null) => ({
    kind,
    ...{ tone: "done" as const, detail, station: kind.startsWith("station") ? { id: "st-1", name: "build-1" } : null, session: null, agent: null },
  });

  it("says that a key was made or revoked, by its name", () => {
    expect(headline(en, note("set_up_key.create", "lab"))).toBe("Made the set-up key lab");
    expect(headline(de, note("set_up_key.create", "lab"))).toBe("Einrichtungsschlüssel lab erstellt");
    expect(headline(en, note("set_up_key.revoke", "lab"))).toBe("Revoked the set-up key lab");
    expect(headline(de, note("set_up_key.revoke", "lab"))).toBe("Einrichtungsschlüssel lab widerrufen");
  });

  it("says that a machine set itself up, or did again", () => {
    expect(headline(en, note("station.set_up", null))).toBe("build-1 added itself with a set-up key");
    expect(headline(de, note("station.set_up", null))).toBe("build-1 hat sich mit einem Einrichtungsschlüssel hinzugefügt");
    expect(headline(en, note("station.set_up_again", null))).toBe("build-1 was set up again with a set-up key");
    expect(headline(de, note("station.set_up_again", null))).toBe("build-1 wurde mit einem Einrichtungsschlüssel neu eingerichtet");
  });
});
