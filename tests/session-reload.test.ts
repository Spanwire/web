// Reloading a driven session with its connectors and plugins chosen again (#338): the ticks start from the session's selection (names the
// station no longer offers left out), unchanged ticks reload it as it is, and Reload asks only on a station with an offer.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReloadTicks, useReloadAction, type ReloadChoice } from "@/app/sessions/[station]/[session]/ReloadDialog";
import { hubSession, SESSION_SOURCE, type SessionSource } from "@/app/sessions/[station]/[session]/session-source";
import { allTicked, noneTicked, reloadSelection, ticked, ticksOf, type Offer } from "@/app/sessions/selection";
import type { DrivenView, Selection } from "@/client/types";
import { copyFor } from "@/components/copy";

afterEach(() => vi.unstubAllGlobals());

const TEAMSCALE = "teamscale@tools";
const OFFER: Offer = {
  connectors: [
    { name: "Gmail", source: "claude.ai" },
    { name: "teamscale", source: "plugin", plugin: TEAMSCALE },
    { name: "playwright", source: "local" },
  ],
  plugins: [{ id: TEAMSCALE, name: "teamscale" }],
};
const SOME: Selection = { connectors: ["teamscale"], plugins: [TEAMSCALE] };
const EN = copyFor("en");
const DE = copyFor("de");
const names = (s: Set<string>) => [...s].sort();

describe("the ticks a reload starts from", () => {
  it("tick everything for all, or for a session whose selection isn't known", () => {
    for (const s of ["all", null, undefined] as const) {
      expect(ticksOf(OFFER, s)).toEqual(allTicked(OFFER));
    }
  });

  it("tick nothing for none, and of a list only what the station still offers", () => {
    expect(ticksOf(OFFER, "none")).toEqual(noneTicked());
    const t = ticksOf(OFFER, { connectors: ["teamscale", "gone"], plugins: [TEAMSCALE, "old@tools"] });
    expect(names(t.connectors)).toEqual(["teamscale"]);
    expect(names(t.plugins)).toEqual([TEAMSCALE]);
  });
});

describe("what a reload sends", () => {
  it("nothing when the ticks make the selection the session has", () => {
    expect(reloadSelection(OFFER, "all", allTicked(OFFER))).toBeUndefined();
    expect(reloadSelection(OFFER, null, allTicked(OFFER))).toBeUndefined();
    expect(reloadSelection(OFFER, "none", noneTicked())).toBeUndefined();
    // A name the station dropped isn't a change: the session reloads as it is.
    expect(reloadSelection(OFFER, { connectors: ["teamscale", "gone"], plugins: [TEAMSCALE] }, ticksOf(OFFER, SOME))).toBeUndefined();
  });

  it("the new selection once the ticks change", () => {
    expect(reloadSelection(OFFER, "all", ticked(allTicked(OFFER), "connectors", "Gmail", false))).toEqual({
      connectors: ["teamscale", "playwright"],
      plugins: [TEAMSCALE],
    });
    expect(reloadSelection(OFFER, SOME, allTicked(OFFER))).toBe("all");
    expect(reloadSelection(OFFER, "all", noneTicked())).toBe("none");
  });

  it("goes to the hub's reload with the station, and the selection only when there is one", async () => {
    const asked: unknown[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: { body?: string }) => {
      asked.push(JSON.parse(init.body ?? "null"));
      return new Response("{}", { status: 200 });
    });
    const hub = hubSession({ station: "box", session: "se-1" });
    await hub.reload();
    await hub.reload("none");
    await hub.reload(SOME);
    expect(asked).toEqual([{ station: "box" }, { station: "box", selection: "none" }, { station: "box", selection: SOME }]);
  });
});

const session = (over: Partial<DrivenView> = {}) => ({ status: "idle", stationOnline: true, selection: SOME, ...over }) as unknown as DrivenView;
/** A source whose reload goes through. */
function reloaded(): Promise<{ ok: true; value: unknown }> {
  return Promise.resolve({ ok: true, value: {} });
}
const SOURCE = { reload: reloaded } as unknown as SessionSource;

/**
 * The menu item Reload gives, drawn as its label and whether it is disabled. Rendered as a component; named as a hook so that both the
 * hooks rule and Teamscale's function naming accept it.
 */
function useMenuItemProbe({ s, choice }: { s: DrivenView; choice: ReloadChoice }) {
  const { action, dialog } = useReloadAction(s, choice, EN.session);
  return createElement("p", null, `${action.label}|${action.disabled}`, dialog);
}
const item = (s: DrivenView, choice: ReloadChoice) =>
  renderToStaticMarkup(createElement(SESSION_SOURCE, { value: SOURCE }, createElement(useMenuItemProbe, { s, choice })));

/** The reload dialog's ticks, with the session's selection ticked, in a language. */
const draw = (lang: typeof EN) =>
  renderToStaticMarkup(
    createElement(ReloadTicks, {
      offer: OFFER,
      ticks: ticksOf(OFFER, SOME),
      setTicks: () => {},
      busy: false,
      onClose: () => {},
      onReload: () => {},
      w: lang.sessions,
      t: lang.session,
    }),
  );

describe("Reload in the session's menu", () => {
  it("asks which connectors and plugins on a station with an offer, and reloads at once without one", () => {
    expect(item(session(), { offer: OFFER, w: EN.sessions })).toBe("<p>Reload…|false</p>");
    expect(item(session(), null)).toBe("<p>Reload|false</p>");
  });

  it("is off while the session works or waits, and while its station is offline", () => {
    expect(item(session({ status: "working" }), null)).toContain("|true");
    expect(item(session({ status: "waiting" }), null)).toContain("|true");
    expect(item(session({ stationOnline: false }), null)).toContain("|true");
  });

  it("shows the ticks as the session has them, with Cancel and Reload, in English and German", () => {
    const en = draw(EN);
    expect(en).toContain("Reload with these connectors and plugins");
    expect(en).toMatch(/checked=""[^>]*\/>teamscale/);
    expect(en).not.toMatch(/checked=""[^>]*\/>Gmail/);
    expect(en).toContain(">Cancel</button>");
    expect(en).toContain(">Reload</button>");
    const de = draw(DE);
    expect(de).toContain("Mit diesen Konnektoren und Plugins neu laden");
    expect(de).toContain(">Abbrechen</button>");
    expect(de).toContain(">Neu laden</button>");
  });
});
