// The start form's ticks over the chosen station's offer (#338): all ticked for each station chosen, until the person changes them.
import { useState } from "react";
import type { Selection, StationView } from "@/client/types";
import { allTicked, hasOffer, selectionOf, type Offer, type Ticks } from "./selection";

/** The offer (null when the station has none), its ticks, and the selection they make. */
export type Ticking = { offer: Offer | null; ticks: Ticks; setTicks: (t: Ticks) => void; selection: Selection | undefined };

/** The ticks for the station chosen: everything until changed, and again everything once another station is chosen. */
export function useTicks(station: StationView | null): Ticking {
  const [changed, setChanged] = useState<{ station: string; ticks: Ticks } | null>(null);
  const host = station?.host;
  const offer = hasOffer(host) ? { connectors: host.connectors, plugins: host.plugins } : null;
  if (!station || !offer) {
    return { offer: null, ticks: { connectors: new Set(), plugins: new Set() }, setTicks: () => {}, selection: undefined };
  }
  const ticks = changed?.station === station.id ? changed.ticks : allTicked(offer);
  return { offer, ticks, setTicks: next => setChanged({ station: station.id, ticks: next }), selection: selectionOf(offer, ticks) };
}
