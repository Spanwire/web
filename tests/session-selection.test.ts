// A session's connectors and plugins (#338, ADR 0071): the start form's ticks over the station's offer, grouped by source and all ticked at
// first, the selection they send, and the words a session's page shows for it.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { start } from "@/app/sessions/actions";
import { ConnectorTicks, OfferTicks } from "@/app/sessions/ConnectorTicks";
import { allTicked, groupsOf, hasOffer, noneTicked, selectionOf, selectionText, sentSelection, ticked, type Offer, type Ticks } from "@/app/sessions/selection";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

afterEach(() => vi.unstubAllGlobals());

const TEAMSCALE = "teamscale@tools";
const SESSIONS = "/api/v1/sessions";
const REVIEW = "review@tools";
const GMAIL = "claude.ai Gmail";

const OFFER: Offer = {
  connectors: [
    { name: "Gmail", source: "claude.ai" },
    { name: "teamscale", source: "plugin", plugin: TEAMSCALE },
    { name: "playwright", source: "local" },
    { name: "orphan", source: "plugin", plugin: "gone@tools" },
  ],
  plugins: [
    { id: TEAMSCALE, name: "teamscale" },
    { id: REVIEW, name: "review" },
  ],
};

const EN = copyFor("en");
const html = (ticks: Ticks) => renderToStaticMarkup(createElement(ConnectorTicks, { offer: OFFER, ticks, setTicks: () => {}, t: EN.sessions }));
/** Each tick's label, and whether it is ticked and enabled, in the order drawn. */
const boxes = (out: string) =>
  [...out.matchAll(/<input type="checkbox"([^>]*)\/>([^<]*)/g)].map(([, attrs, label]) => ({
    label,
    checked: attrs.includes("checked"),
    disabled: attrs.includes("disabled"),
  }));

describe("the station's offer", () => {
  it("is there only when the station names a connector or a plugin", () => {
    expect(hasOffer(OFFER)).toBe(true);
    expect(hasOffer({ connectors: [], plugins: [{ id: "p", name: "p" }] })).toBe(true);
    expect(hasOffer({ connectors: [], plugins: [] })).toBe(false);
    expect(hasOffer({})).toBe(false);
    expect(hasOffer(null)).toBe(false);
  });

  it("is grouped by source, a plugin's servers under it, and a server of a plugin not offered with the local ones", () => {
    const groups = groupsOf(OFFER);
    expect(groups.claude.map(c => c.name)).toEqual(["Gmail"]);
    expect(groups.plugins.map(g => [g.plugin.id, g.servers.map(c => c.name)])).toEqual([
      [TEAMSCALE, ["teamscale"]],
      [REVIEW, []],
    ]);
    expect(groups.local.map(c => c.name)).toEqual(["playwright", "orphan"]);
  });
});

describe("the start form's ticks", () => {
  it("are drawn all ticked, by group, with None and All", () => {
    const out = html(allTicked(OFFER));
    expect(boxes(out)).toEqual([
      { label: "Gmail", checked: true, disabled: false },
      { label: "teamscale", checked: true, disabled: false },
      { label: "teamscale", checked: true, disabled: false },
      { label: "review", checked: true, disabled: false },
      { label: "playwright", checked: true, disabled: false },
      { label: "orphan", checked: true, disabled: false },
    ]);
    for (const word of [
      EN.sessions.connectorsClaude,
      EN.sessions.connectorsPlugins,
      EN.sessions.connectorsLocal,
      EN.sessions.connectorsNone,
      EN.sessions.connectorsAll,
    ]) {
      expect(out).toContain(`>${word}<`);
    }
  });

  it("show a claude.ai connector without its prefix, in even columns, and still send the whole name (#460)", () => {
    const offer: Offer = {
      connectors: [
        { name: GMAIL, source: "claude.ai" },
        { name: "playwright", source: "local" },
      ],
      plugins: [],
    };
    const out = renderToStaticMarkup(createElement(ConnectorTicks, { offer, ticks: allTicked(offer), setTicks: () => {}, t: EN.sessions }));
    expect(boxes(out)).toEqual([
      { label: "Gmail", checked: true, disabled: false },
      { label: "playwright", checked: true, disabled: false },
    ]);
    expect(out).toContain("sm:grid-cols-2");
    expect(selectionOf(offer, allTicked(offer))).toBe("all");
    expect(selectionOf(offer, ticked(noneTicked(), "connectors", GMAIL, true))).toEqual({ connectors: [GMAIL], plugins: [] });
  });

  it("leave out a group the station has nothing in", () => {
    const out = renderToStaticMarkup(
      createElement(ConnectorTicks, { offer: { connectors: [OFFER.connectors[0]], plugins: [] }, ticks: noneTicked(), setTicks: () => {}, t: EN.sessions }),
    );
    expect(out).toContain(EN.sessions.connectorsClaude);
    expect(out).not.toContain(EN.sessions.connectorsPlugins);
    expect(out).not.toContain(EN.sessions.connectorsLocal);
  });
});

describe("the start form's ticks, changed", () => {
  it("turn a plugin's servers off with the plugin", () => {
    const ticks = ticked(allTicked(OFFER), "plugins", TEAMSCALE, false);
    expect(boxes(html(ticks)).slice(1, 3)).toEqual([
      { label: "teamscale", checked: false, disabled: false },
      { label: "teamscale", checked: false, disabled: true },
    ]);
  });

  it("are not drawn for a station without an offer", () => {
    const none = { offer: null, ticks: noneTicked(), setTicks: () => {}, selection: undefined };
    expect(renderToStaticMarkup(createElement(OfferTicks, { ticking: none, t: EN.sessions }))).toBe("");
    const some = { offer: OFFER, ticks: allTicked(OFFER), setTicks: () => {}, selection: "all" as const };
    expect(renderToStaticMarkup(createElement(OfferTicks, { ticking: some, t: EN.sessions }))).toContain('data-testid="connector-ticks"');
  });
});

describe("the selection the ticks make", () => {
  it("is all with everything ticked and none with nothing", () => {
    expect(selectionOf(OFFER, allTicked(OFFER))).toBe("all");
    expect(selectionOf(OFFER, noneTicked())).toBe("none");
  });

  it("names what is ticked, in the offer's order, and only what the station offers", () => {
    let ticks = ticked(allTicked(OFFER), "connectors", "Gmail", false);
    ticks = ticked(ticks, "plugins", REVIEW, false);
    ticks = ticked(ticks, "connectors", "not-offered", true);
    expect(selectionOf(OFFER, ticks)).toEqual({ connectors: ["teamscale", "playwright", "orphan"], plugins: [TEAMSCALE] });
  });

  it("leaves out a plugin's servers when the plugin is unticked", () => {
    const ticks = ticked(allTicked(OFFER), "plugins", TEAMSCALE, false);
    expect(selectionOf(OFFER, ticks)).toEqual({ connectors: ["Gmail", "playwright", "orphan"], plugins: [REVIEW] });
  });
});

describe("the selection sent", () => {
  it("is sent only for a driven start that leaves something out", () => {
    const some = { connectors: ["Gmail"], plugins: [] };
    expect(sentSelection("all", true)).toBeUndefined();
    expect(sentSelection("none", true)).toBe("none");
    expect(sentSelection(some, true)).toEqual(some);
    expect(sentSelection("none", false)).toBeUndefined();
    expect(sentSelection(undefined, true)).toBeUndefined();
  });

  it("goes to the hub with the start", async () => {
    const asked = hub([201, {}], [201, {}]);
    await start({ station: "box", prompt: "", bindAgent: "", driven: true, selection: "none" });
    await start({ station: "box", prompt: "", bindAgent: "", driven: true, selection: { connectors: ["Gmail"], plugins: [TEAMSCALE] } });
    expect(asked.map(([m, u, b]) => [m, u, b])).toEqual([
      ["POST", SESSIONS, { station: "box", driven: true, selection: "none" }],
      ["POST", SESSIONS, { station: "box", driven: true, selection: { connectors: ["Gmail"], plugins: [TEAMSCALE] } }],
    ]);
  });
});

describe("a session's selection in words", () => {
  it("says all, none, or the names", () => {
    for (const lang of ["en", "de"] as const) {
      const w = copyFor(lang).session;
      expect(selectionText(undefined, w)).toBe(w.selectionAll);
      expect(selectionText("all", w)).toBe(w.selectionAll);
      expect(selectionText("none", w)).toBe(w.selectionNone);
      expect(selectionText({ connectors: [], plugins: [] }, w)).toBe(w.selectionNone);
      expect(selectionText({ connectors: ["Gmail"], plugins: [TEAMSCALE] }, w)).toBe("Gmail, teamscale@tools");
    }
  });
});
