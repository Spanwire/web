// Where the start form can start a session (#364): the hub's stations, and in Spanwire's app this machine's whose sessions stay off the hub,
// over their door, without an agent or workspaces, which only the hub gives a session (#320, ADR 0065).
import type { LocalStation } from "@/client/local";
import { localPlatform } from "@/client/local";
import { useRouter } from "@/client/navigation";
import type { StationView } from "@/client/types";
import { fill } from "@/components/fill";
import type { SessionsCopy } from "./copy";
import { joinStations, localKey, startsOverDoor, startsThroughHub } from "./joined-stations";
import { localPageOf, startLocal } from "./local-start";
import type { Say } from "./SessionDialogs";
import type { Drive } from "./StartForm";

/** A station the form can start on: one of the hub's, or one of this machine's over its door. */
export type Place = { value: string; label: string; enabled: boolean; hub: StationView | null; door: LocalStation | null };

/**
 * The stations to start on, in one list: the hub's (the offline ones shown but not choosable), and this machine's whose sessions stay off
 * the hub, over their door, once each. On a station's own page only that station; a door alone is on none.
 */
export function placesOf(stations: StationView[], doors: LocalStation[] | null, single: boolean, t: SessionsCopy): Place[] {
  const here = t.onThisMac[localPlatform() ?? "macos"];
  return joinStations(stations, doors).flatMap((j): Place[] => {
    if (startsOverDoor(j) && (j.hub || !single)) {
      const door = j.door as LocalStation;
      return [{ value: localKey(door.name), label: fill(t.localOption, { name: j.name, where: here }), enabled: true, hub: null, door }];
    }
    const s = j.hub;
    if (!s) {
      return [];
    }
    return [{ value: s.id, label: s.online ? s.name : `${s.name} ${t.offlineSuffix}`, enabled: startsThroughHub(s), hub: s, door: null }];
  });
}

/** A start over a door begins driven, in the station's default mode and start folder, and without Remote Control: nothing leaves the machine unasked. */
export const FIRST_LOCAL_DRIVE: Drive = { driven: true, mode: "", folder: "", remoteControl: false };

/**
 * Starts a session over a door: a driven one opens on its local page, any other says it started, through `onDone`; a refusal says why.
 * Never through the hub (#320, ADR 0065).
 */
export function useDoorStart(t: SessionsCopy, onDone: Say) {
  const router = useRouter();
  return async (door: LocalStation, prompt: string, drive: Drive, setPrompt: (p: string) => void) => {
    const r = await startLocal(door.name, prompt, drive);
    if (!r.ok) {
      return () => onDone(false, `${t.failed} ${r.error}`);
    }
    return () => {
      setPrompt("");
      if (r.value.sessionId) {
        router.push(localPageOf(door.name, r.value.sessionId));
      }
      onDone(true, fill(t.started, { name: r.value.name, station: door.name }));
    };
  };
}
