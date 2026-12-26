// The hooks of updating stations from the page (#67): one station's Update button, Update all, and reading the list again when Spanwire
// gives up on an update. What they decide is in station-update.ts.
import { useEffect, useRef, useState } from "react";
import type { StationView } from "@/client/types";
import { fill } from "@/components/fill";
import { useToast } from "@/components/shell/Toasts";
import { update } from "./actions";
import type { SessionsCopy } from "./copy";
import { canUpdate, nextGiveUp, readFrom, updateEach, watchedList } from "./station-update";

/** Says that a station refused to be updated, and why. */
function useSayRefused(t: SessionsCopy) {
  const say = useToast();
  return (s: StationView, error: string) => say(false, fill(t.updateRefused, { name: s.name, error }));
}

/** One station's Update button: asks it, and says why when it is refused. How the update goes is in the live list. */
export function useStationUpdate(s: StationView, t: SessionsCopy) {
  const refused = useSayRefused(t);
  const [pending, setPending] = useState(false);
  async function ask() {
    setPending(true);
    const r = await update(s.id);
    setPending(false);
    if (!r.ok) {
      refused(s, r.error);
    }
  }
  return { pending, ask };
}

/** Update all: the stations that can be asked, which one it is at while it runs, and starting it. */
export function useUpdateAll(stations: StationView[], t: SessionsCopy) {
  const say = useToast();
  const onRefused = useSayRefused(t);
  const [list] = useState(() => watchedList(stations));
  useEffect(() => list.changed(stations), [list, stations]);
  useEffect(() => {
    list.enter();
    return list.leave;
  }, [list]);
  const [turn, setTurn] = useState<{ n: number; total: number } | null>(null);
  const ids = stations.filter(canUpdate).map(s => s.id);
  async function start() {
    const total = ids.length;
    const done = await updateEach(ids, {
      ...list,
      ask: update,
      onTurn: n => setTurn({ n, total }),
      onRefused,
    });
    setTurn(null);
    say(done === total, fill(done === total ? t.updateAllDone : t.updateAllPartly, { done, total }));
  }
  return { count: ids.length, turn, start };
}

/** Reads the list again once Spanwire gives up on a running update, until the list says how it ended (readFrom). */
export function useReadAtGiveUp(stations: StationView[], read: () => void) {
  const at = nextGiveUp(stations);
  const latest = useRef(read);
  useEffect(() => {
    latest.current = read;
  }, [read]);
  useEffect(() => (at ? readFrom(at, () => latest.current()) : undefined), [at]);
}
