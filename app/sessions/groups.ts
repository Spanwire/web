// A person's groups of connectors (#461): names the person keeps under a name of their own, the same on every device and for every
// station. A group is a wish; the station's offer decides what loads. Here, what a group ticks on a station, what it names that the station
// lacks, which group the ticks make, how many load, and what "Save" keeps.
import type { Done } from "./run-as";
import { loads, selectionOf, shortConnector, shortPlugin, type Offer, type Ticks } from "./selection";

/** A group as the hub keeps it: connector names and plugin ids, under the person's name for it. */
export type ConnectorGroup = { id: string; name: string; connectors: string[]; plugins: string[]; updatedAt?: string };

/** A group's lists, as saved: what loads here, and what the group names that this station doesn't offer. */
export type GroupLists = Pick<ConnectorGroup, "connectors" | "plugins">;

/** Keeping a group: new without an id, changed (name, lists or both) with one; and deleting one by its id. */
export type GroupActions = {
  save: (group: { id?: string; name: string } & GroupLists) => Promise<Done<ConnectorGroup>>;
  remove: (id: string) => Promise<Done<unknown>>;
};

/** The ticks a group makes on a station: exactly what it names that the station offers. */
export function groupTicks(offer: Offer, group: GroupLists): Ticks {
  const connectors = new Set(group.connectors);
  const plugins = new Set(group.plugins);
  return {
    connectors: new Set(offer.connectors.filter(c => connectors.has(c.name)).map(c => c.name)),
    plugins: new Set(offer.plugins.filter(p => plugins.has(p.id)).map(p => p.id)),
  };
}

/** What a group names that the station doesn't offer, as the page shows names: connectors short, plugins without their marketplace. */
export function notOffered(offer: Offer, group: GroupLists): string[] {
  const connectors = new Set(offer.connectors.map(c => c.name));
  const plugins = new Set(offer.plugins.map(p => p.id));
  return [...group.connectors.filter(n => !connectors.has(n)).map(shortConnector), ...group.plugins.filter(id => !plugins.has(id)).map(shortPlugin)];
}

/** Whether lists name anything: the hub refuses an empty group (400). */
export const namesAny = (lists: GroupLists): boolean => lists.connectors.length > 0 || lists.plugins.length > 0;

/** Whether the station offers nothing of a group: its button can't start anything there. */
export const offersNothing = (offer: Offer, group: GroupLists): boolean => selectionOf(offer, groupTicks(offer, group)) === "none";

/** The same selection from two sets of ticks: a plugin's server counts only with its plugin. */
const same = (offer: Offer, a: Ticks, b: Ticks) => JSON.stringify(selectionOf(offer, a)) === JSON.stringify(selectionOf(offer, b));

/** The group whose ticks these are, as far as the station offers it; null once a single tick differs from every group. */
export function pressedGroup(offer: Offer, ticks: Ticks, groups: ConnectorGroup[]): ConnectorGroup | null {
  return groups.find(g => !offersNothing(offer, g) && same(offer, ticks, groupTicks(offer, g))) ?? null;
}

/** How many of the offer load with these ticks ("5 of 28 on"): connectors and plugins, a plugin's server only with its plugin. */
export function loadCount(offer: Offer, ticks: Ticks): { on: number; of: number } {
  const on = offer.connectors.filter(c => loads(offer, ticks, c)).length + offer.plugins.filter(p => ticks.plugins.has(p.id)).length;
  return { on, of: offer.connectors.length + offer.plugins.length };
}

/**
 * The lists "Save as group" or "Change to the current ticks" sends: what loads here, plus what `group` names that this station doesn't
 * offer, so a group made on one station keeps the names another one has. The hub stores what it gets.
 */
export function savedLists(offer: Offer, ticks: Ticks, group?: GroupLists): GroupLists {
  const here = {
    connectors: offer.connectors.filter(c => loads(offer, ticks, c)).map(c => c.name),
    plugins: offer.plugins.filter(p => ticks.plugins.has(p.id)).map(p => p.id),
  };
  if (!group) {
    return here;
  }
  const offered = new Set([...offer.connectors.map(c => c.name), ...offer.plugins.map(p => p.id)]);
  return {
    connectors: [...here.connectors, ...group.connectors.filter(n => !offered.has(n))],
    plugins: [...here.plugins, ...group.plugins.filter(id => !offered.has(id))],
  };
}

/** Saving the current ticks as a new group: what loads here. */
export const saveAsGroup = (actions: GroupActions, offer: Offer, ticks: Ticks, name: string) => actions.save({ name, ...savedLists(offer, ticks) });

/** Renaming a group, its lists as they are. */
export const renameGroup = (actions: GroupActions, group: ConnectorGroup, name: string) =>
  actions.save({ id: group.id, name, connectors: group.connectors, plugins: group.plugins });

/** Changing a group to the current ticks, keeping what it names that this station doesn't offer. */
export const updateGroup = (actions: GroupActions, offer: Offer, ticks: Ticks, group: ConnectorGroup) =>
  actions.save({ id: group.id, name: group.name, ...savedLists(offer, ticks, group) });
