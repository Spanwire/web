// Updating stations from the page (#67, Spanwire ADR 0107): what a station's `selfUpdate` means for the page, and Update all, which asks
// one station after the other, since two stations of one machine share a package manager and would block each other. No React in here; the
// hooks are in useStationUpdates.ts.
import type { StationView } from "@/client/types";
import type { Done } from "./run-as";

/** Why a station isn't asked to update itself now. */
export type Blocked = NonNullable<StationView["selfUpdate"]["blocked"]>;

/** Whether the station is being updated: asked from Spanwire, or, as it says itself, started on its machine. */
export const isUpdating = (s: StationView) => s.selfUpdate.state === "running" || s.selfUpdate.blocked === "running";

/** Whether the page offers to update the station: a newer version is out, and nothing speaks against asking. */
export const canUpdate = (s: StationView) => s.update !== null && s.selfUpdate.blocked === null;

/** What bars the station from ever updating itself as it is now, so that its command is shown instead of the button. */
const BY_HAND: readonly Blocked[] = ["presence", "too_old", "cannot"];

/** Whether the station has to be updated on its machine, with the command. */
export const updatesByHand = (s: StationView) => s.update !== null && s.selfUpdate.blocked !== null && BY_HAND.includes(s.selfUpdate.blocked);

/** The earliest time at which Spanwire gives up on one of the running updates; null while none runs. */
export function nextGiveUp(stations: StationView[]): string | null {
  const times = stations.flatMap(s => (s.selfUpdate.state === "running" && s.selfUpdate.givesUpAt ? [s.selfUpdate.givesUpAt] : []));
  return times.sort()[0] ?? null;
}

/** What Update all works with: the live list, asking a station, waiting for the list to change, and telling the person. */
export type Rounds = {
  /** The station as the live list has it now. */
  find: (id: string) => StationView | undefined;
  ask: (id: string) => Promise<Done<{ askedAt: string }>>;
  /** Resolves once `holds` is true of the live list. */
  until: (holds: () => boolean) => Promise<void>;
  /** The how-manieth station it is at, from 1. */
  onTurn: (n: number) => void;
  onRefused: (s: StationView, error: string) => void;
};

/** Whether the update asked for at `askedAt` is over; the list may still show the time before it was asked. A station that is gone is over. */
function isOver(s: StationView | undefined, askedAt: string): boolean {
  return !s || (s.selfUpdate.state !== "running" && (s.selfUpdate.askedAt ?? "") >= askedAt);
}

/**
 * Asks the stations one after the other, each only when the one before isn't running any more, and goes on after one that failed or was
 * refused. One that can't be asked when its turn comes (offline by then, say) is left out. Answers how many are up to date in the end.
 */
export async function updateEach(ids: string[], r: Rounds): Promise<number> {
  for (const [i, id] of ids.entries()) {
    r.onTurn(i + 1);
    await r.until(() => isOver(r.find(id), "")); // it may have been asked elsewhere meanwhile
    const s = r.find(id);
    if (!s || !canUpdate(s)) {
      continue;
    }
    const asked = await r.ask(id);
    if (!asked.ok) {
      r.onRefused(s, asked.error);
    }
    await r.until(() => isOver(r.find(id), asked.ok ? asked.value.askedAt : ""));
  }
  return ids.filter(id => r.find(id)?.update === null).length;
}

/** The live list for something that waits on it: `find` a station in it as it is now, and `until` a condition holds of it. */
export function watchedList(stations: StationView[]) {
  let latest = stations;
  let left = false;
  const waiting = new Set<() => void>();
  return {
    find: (id: string) => latest.find(s => s.id === id),
    until: (holds: () => boolean) =>
      new Promise<void>(resolve => {
        const look = () => {
          if (!left && holds()) {
            waiting.delete(look);
            resolve();
          }
        };
        waiting.add(look);
        look();
      }),
    /** The list changed: whatever waits looks again. */
    changed(now: StationView[]) {
      latest = now;
      waiting.forEach(look => look());
    },
    /** The page shows the list; React's strict mode leaves and enters once more. */
    enter() {
      left = false;
    },
    /** The page is left: nothing that waits goes on, now or later, so Update all asks no further station. */
    leave() {
      left = true;
      waiting.clear();
    },
  };
}

/** How long after `givesUpAt` the list is read, and how long between two reads while it still says running (the clocks may differ). */
const READ_AFTER_MS = 1000;
const READ_AGAIN_MS = 15_000;

/**
 * Reads the list again once Spanwire gives up on an update, at `givesUpAt`, and on until stopped: after a restart of the hub nothing else
 * tells the page that it failed. Answers how to stop it.
 */
export function readFrom(givesUpAt: string, read: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const again = () => {
    read();
    timer = setTimeout(again, READ_AGAIN_MS);
  };
  timer = setTimeout(again, Math.max(0, Date.parse(givesUpAt) - Date.now()) + READ_AFTER_MS);
  return () => clearTimeout(timer);
}
