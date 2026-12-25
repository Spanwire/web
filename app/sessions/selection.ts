// A session's connectors and plugins (#338, ADR 0071): the station's offer as the start form groups it, the ticks over it, the selection
// they make, and the words a session's page shows for the selection it has. Only names: the station decides what each one loads.
import type { Connector, Plugin, Selection, StationView } from "@/client/types";
import { fill } from "@/components/fill";

/** What a station offers its driven sessions. */
export type Offer = Pick<NonNullable<StationView["host"]>, "connectors" | "plugins">;

/** The offer ticked: connectors by name, plugins by id. */
export type Ticks = { connectors: Set<string>; plugins: Set<string> };

/** A plugin with the servers it brings. */
export type PluginGroup = { plugin: Plugin; servers: Connector[] };

/** The offer as the form lists it: claude.ai connectors, plugins with their servers, local servers. */
export type OfferGroups = { claude: Connector[]; plugins: PluginGroup[]; local: Connector[] };

/** Whether the station offers anything to choose from; a presence-only station or one too old for it offers nothing. */
export const hasOffer = (offer: Partial<Offer> | null | undefined): offer is Offer => !!offer && (!!offer.connectors?.length || !!offer.plugins?.length);

/** A connector as the page shows it: without the "claude.ai " prefix its group's heading already says (#460); what is sent stays whole. */
export const shortConnector = (name: string) => name.replace(/^claude\.ai /, "");

/** A plugin id as the page shows it: without its marketplace ("teamscale@teamscale" is "teamscale"). */
export const shortPlugin = (id: string) => id.replace(/@.*$/, "");

/** The offer grouped by where each connector comes from; a plugin's server whose plugin isn't offered is listed as a server of its own. */
export function groupsOf(offer: Offer): OfferGroups {
  const ids = new Set(offer.plugins.map(p => p.id));
  const ofPlugin = (c: Connector) => c.source === "plugin" && !!c.plugin && ids.has(c.plugin);
  return {
    claude: offer.connectors.filter(c => c.source === "claude.ai"),
    plugins: offer.plugins.map(plugin => ({ plugin, servers: offer.connectors.filter(c => ofPlugin(c) && c.plugin === plugin.id) })),
    local: offer.connectors.filter(c => c.source === "local" || (c.source === "plugin" && !ofPlugin(c))),
  };
}

/** Everything ticked: what a session loads by default. */
export const allTicked = (offer: Offer): Ticks => ({ connectors: new Set(offer.connectors.map(c => c.name)), plugins: new Set(offer.plugins.map(p => p.id)) });

/** Nothing ticked. */
export const noneTicked = (): Ticks => ({ connectors: new Set(), plugins: new Set() });

/** The ticks with one connector or plugin ticked or not. */
export function ticked(ticks: Ticks, kind: keyof Ticks, name: string, on: boolean): Ticks {
  const next = new Set(ticks[kind]);
  if (on) {
    next.add(name);
  } else {
    next.delete(name);
  }
  return { ...ticks, [kind]: next };
}

/** Whether a connector loads with these ticks: ticked, and for a plugin's server, its plugin ticked too. */
export function loads(offer: Offer, ticks: Ticks, c: Connector): boolean {
  const group = groupsOf(offer).plugins.find(g => g.servers.includes(c));
  return ticks.connectors.has(c.name) && (!group || ticks.plugins.has(group.plugin.id));
}

/**
 * The selection the ticks make, in the offer's order and only of what it offers: everything ticked is "all", nothing "none", anything else
 * the names; a plugin's server counts only with its plugin.
 */
export function selectionOf(offer: Offer, ticks: Ticks): Selection {
  const connectors = offer.connectors.filter(c => loads(offer, ticks, c)).map(c => c.name);
  const plugins = offer.plugins.filter(p => ticks.plugins.has(p.id)).map(p => p.id);
  if (connectors.length === offer.connectors.length && plugins.length === offer.plugins.length) {
    return "all";
  }
  if (!connectors.length && !plugins.length) {
    return "none";
  }
  return { connectors, plugins };
}

/**
 * The ticks a session's selection makes over the offer, for choosing again on a reload: "all" (or none known) ticks everything, "none"
 * nothing; of a list only what the station still offers.
 */
export function ticksOf(offer: Offer, selection: Selection | null | undefined): Ticks {
  if (selection === undefined || selection === null || selection === "all") {
    return allTicked(offer);
  }
  if (selection === "none") {
    return noneTicked();
  }
  const connectors = new Set(selection.connectors);
  const plugins = new Set(selection.plugins);
  return {
    connectors: new Set(offer.connectors.filter(c => connectors.has(c.name)).map(c => c.name)),
    plugins: new Set(offer.plugins.filter(p => plugins.has(p.id)).map(p => p.id)),
  };
}

/** What a reload sends: the selection the ticks make, or nothing when they make the one the session had, so it reloads as it is. */
export function reloadSelection(offer: Offer, had: Selection | null | undefined, ticks: Ticks): Selection | undefined {
  const next = selectionOf(offer, ticks);
  return JSON.stringify(next) === JSON.stringify(selectionOf(offer, ticksOf(offer, had))) ? undefined : next;
}

/** What a start sends: nothing for a background start, which can't take one, or for "all", the default. */
export const sentSelection = (selection: Selection | undefined, driven: boolean): Selection | undefined =>
  driven && selection !== "all" ? selection : undefined;

/** The words for a session's selection. */
export type SelectionWords = { selectionAll: string; selectionNone: string; selectionSome: string };

/** A session's selection in words: "All connectors", "No connectors", or the names it loads. */
export function selectionText(selection: Selection | null | undefined, w: SelectionWords): string {
  if (selection === undefined || selection === null || selection === "all") {
    return w.selectionAll;
  }
  if (selection === "none") {
    return w.selectionNone;
  }
  const names = [...selection.connectors, ...selection.plugins];
  return names.length ? fill(w.selectionSome, { names: names.join(", ") }) : w.selectionNone;
}
