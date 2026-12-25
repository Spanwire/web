// A person's groups of connectors (#461): a tap ticks a group as far as the station offers it, the button of the group the ticks make is
// pressed, what a group names and the station lacks is said, "5 of 28 on" counts what loads, and saving keeps what this station lacks.
import { describe, expect, it } from "vitest";
import { groupTicks, loadCount, notOffered, offersNothing, pressedGroup, savedLists, type ConnectorGroup } from "@/app/sessions/groups";
import { allTicked, noneTicked, selectionOf, ticked, type Offer } from "@/app/sessions/selection";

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

  it("says what it names that the station doesn't offer", () => {
    expect(notOffered(OFFER, DEV)).toEqual(["GitHub", LINT]);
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
