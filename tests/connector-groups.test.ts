// A person's groups of connectors (#461): a tap ticks a group as far as the station offers it, the button of the group the ticks make is
// pressed, what a group names and the station lacks is said, "5 of 28 on" counts what loads, and saving keeps what this station lacks.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ConnectorTicks } from "@/app/sessions/ConnectorTicks";
import { groupTicks, loadCount, notOffered, offersNothing, pressedGroup, savedLists, type ConnectorGroup } from "@/app/sessions/groups";
import { allTicked, noneTicked, selectionOf, ticked, type Offer, type Ticks } from "@/app/sessions/selection";
import { copyFor } from "@/components/copy";

const TEAMSCALE = "teamscale@tools";
const REVIEW = "review@tools";
const SERVER = "teamscale";
const LOCAL = "playwright";
const LINT = "lint@tools";

const OFFER: Offer = {
  connectors: [
    { name: "Gmail", source: "claude.ai" },
    { name: "Calendar", source: "claude.ai" },
    { name: SERVER, source: "plugin", plugin: TEAMSCALE },
    { name: LOCAL, source: "local" },
  ],
  plugins: [
    { id: TEAMSCALE, name: SERVER },
    { id: REVIEW, name: "review" },
  ],
};

const group = (name: string, connectors: string[], plugins: string[] = []): ConnectorGroup => ({ id: name.toLowerCase(), name, connectors, plugins });
const DEV = group("Development", [SERVER, LOCAL, "GitHub"], [TEAMSCALE, LINT]);
const BUSINESS = group("Business", ["Gmail", "Calendar"]);
const ELSEWHERE = group("Elsewhere", ["Notion"], ["other@tools"]);

describe("a group tapped", () => {
  it("ticks exactly what it names that the station offers", () => {
    const ticks = groupTicks(OFFER, DEV);
    expect(selectionOf(OFFER, ticks)).toEqual({ connectors: [SERVER, LOCAL], plugins: [TEAMSCALE] });
  });

  it("says what it names that the station doesn't offer, in the names the page shows", () => {
    expect(notOffered(OFFER, DEV)).toEqual(["GitHub", "lint"]);
    expect(notOffered(OFFER, { connectors: ["claude.ai Notion"], plugins: [] })).toEqual(["Notion"]);
    expect(notOffered(OFFER, BUSINESS)).toEqual([]);
  });

  it("offers nothing when the station has none of it, and something otherwise", () => {
    expect(offersNothing(OFFER, ELSEWHERE)).toBe(true);
    expect(offersNothing(OFFER, BUSINESS)).toBe(false);
  });
});

describe("the group pressed", () => {
  it("is the one whose ticks the person has, ignoring what the station lacks", () => {
    expect(pressedGroup(OFFER, groupTicks(OFFER, DEV), [BUSINESS, DEV])?.name).toBe("Development");
  });

  it("is none once a single tick changes", () => {
    const ticks = ticked(groupTicks(OFFER, BUSINESS), "connectors", LOCAL, true);
    expect(pressedGroup(OFFER, ticks, [BUSINESS, DEV])).toBeNull();
  });

  it("counts a plugin's server only with its plugin, as loading does", () => {
    const serverWithoutPlugin = ticked(groupTicks(OFFER, BUSINESS), "connectors", SERVER, true);
    expect(pressedGroup(OFFER, serverWithoutPlugin, [BUSINESS])?.name).toBe("Business");
  });
});

describe("what loads, counted", () => {
  it("counts connectors and plugins that load, of all offered", () => {
    expect(loadCount(OFFER, allTicked(OFFER))).toEqual({ on: 6, of: 6 });
    expect(loadCount(OFFER, noneTicked())).toEqual({ on: 0, of: 6 });
    expect(loadCount(OFFER, groupTicks(OFFER, DEV))).toEqual({ on: 3, of: 6 });
  });

  it("leaves out a plugin's server while its plugin is off", () => {
    const ticks = ticked(noneTicked(), "connectors", SERVER, true);
    expect(loadCount(OFFER, ticks)).toEqual({ on: 0, of: 6 });
  });
});

describe("the ticks saved as a group", () => {
  it("are what loads here, for a new group", () => {
    expect(savedLists(OFFER, groupTicks(OFFER, BUSINESS))).toEqual({ connectors: ["Gmail", "Calendar"], plugins: [] });
  });

  it("keep what the group names and this station doesn't offer, when a group is changed to them", () => {
    const ticks = ticked(groupTicks(OFFER, DEV), "connectors", LOCAL, false);
    expect(savedLists(OFFER, ticks, DEV)).toEqual({ connectors: [SERVER, "GitHub"], plugins: [TEAMSCALE, LINT] });
  });

  it("drop what this station offers and is no longer ticked", () => {
    expect(savedLists(OFFER, noneTicked(), DEV)).toEqual({ connectors: ["GitHub"], plugins: [LINT] });
  });
});

const EN = copyFor("en").sessions;
const draw = (ticks: Ticks, groups: ConnectorGroup[] = [BUSINESS, DEV, ELSEWHERE], t = EN) =>
  renderToStaticMarkup(createElement(ConnectorTicks, { offer: OFFER, ticks, setTicks: () => {}, groups, t }));
/** Each button of the row with whether it is pressed and whether it can be picked. */
const row = (out: string) =>
  [...out.matchAll(/<button([^>]*)>([^<]*)<\/button>/g)].map(([, attrs, label]) => ({
    label,
    pressed: attrs.includes('aria-pressed="true"'),
    disabled: attrs.includes('disabled=""'),
  }));

describe("the ticks with the person's groups", () => {
  it("offer All, None and each group, the one the ticks make pressed, one the station has nothing of not to pick", () => {
    expect(row(draw(groupTicks(OFFER, BUSINESS)))).toEqual([
      { label: "All", pressed: false, disabled: false },
      { label: "None", pressed: false, disabled: false },
      { label: "Business", pressed: true, disabled: false },
      { label: "Development", pressed: false, disabled: false },
      { label: "Elsewhere", pressed: false, disabled: true },
    ]);
    expect(row(draw(allTicked(OFFER)))[0]).toEqual({ label: "All", pressed: true, disabled: false });
  });

  it("say in one line what the pressed group names and the station doesn't offer", () => {
    expect(draw(groupTicks(OFFER, DEV))).toContain("Not on this station: GitHub, lint");
    expect(draw(groupTicks(OFFER, BUSINESS))).not.toContain("Not on this station");
  });
});

describe("the single ticks, folded", () => {
  it("are under how many are on, in either language", () => {
    expect(draw(groupTicks(OFFER, DEV))).toMatch(/<details[^>]*>.*3 of 6 on.*type="checkbox"/s);
    expect(draw(noneTicked(), [], copyFor("de").sessions)).toContain("0 von 6 an");
  });

  it("are only All and None where the hub keeps no groups", () => {
    expect(row(draw(allTicked(OFFER), [])).map(b => b.label)).toEqual(["All", "None"]);
  });
});
