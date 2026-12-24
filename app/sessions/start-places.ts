// Where the start form can start a session (#364): the hub's stations, and in Spanwire's app this machine's whose sessions stay off the hub,
// over their door, without an agent or workspaces, which only the hub gives a session (#320, ADR 0065).
import type { LocalStation } from "@/client/local";
import { localPlatform } from "@/client/local";
import { useRouter } from "@/client/navigation";
import { useState } from "react";
import type { StationView } from "@/client/types";
import { fill } from "@/components/fill";
import type { SessionsCopy } from "./copy";
import { isLocalKey, joinStations, startsOverDoor, startsThroughHub, startValueOf } from "./joined-stations";
import { localPageOf, startLocal } from "./local-start";
import type { Say } from "./SessionDialogs";
import type { Drive } from "./DrivenFields";

/** A station the form can start on: one of the hub's, or one of this machine's over its door. */
export type Place = {
  value: string;
  label: string;
  enabled: boolean;
  hub: StationView | null;
  door: LocalStation | null;
  /** Whether it starts over a door here: then the form asks no agent or workspaces, also while the door is closed. */
  overDoor: boolean;
};

/**
 * The stations to start on, in one list: the hub's (the offline ones shown but not choosable), and this machine's whose sessions stay off
 * the hub, over their door, once each. On a station's own page only that station; a door alone is on none.
 */
export function placesOf(stations: StationView[], doors: LocalStation[] | null, single: boolean, t: SessionsCopy): Place[] {
  const here = t.onThisMac[localPlatform() ?? "macos"];
  return joinStations(stations, doors).flatMap((j): Place[] => {
    if (startsOverDoor(j) && (j.hub || !single)) {
      const door = j.door as LocalStation;
      return [{ value: startValueOf(j), label: fill(t.localOption, { name: j.name, where: here }), enabled: true, hub: null, door, overDoor: true }];
    }
    const s = j.hub;
    if (!s) {
      return [];
    }
    return [
      { value: startValueOf(j), label: s.online ? s.name : `${s.name} ${t.offlineSuffix}`, enabled: startsThroughHub(s), hub: s, door: null, overDoor: false },
    ];
  });
}

/**
 * The station the form starts on, and the list it shows. Nothing chosen yet: the first that can start. Once one is chosen (by a row's Start
 * session or in the list) it stays chosen: one that can't start now, or whose door has closed and left the list, is shown unavailable (under
 * the name it had when chosen, `label`), and Start waits, rather than the prompt going to another station.
 */
export function chosenOf(options: Place[], station: string, label: string, t: SessionsCopy): { place: Place | null; shown: Place[] } {
  if (!station) {
    return { place: options.find(p => p.enabled) ?? null, shown: options };
  }
  const found = options.find(p => p.value === station);
  if (found) {
    return { place: found, shown: options };
  }
  const gone: Place = { value: station, label: `${label || station} ${t.offlineSuffix}`, enabled: false, hub: null, door: null, overDoor: isLocalKey(station) };
  return { place: gone, shown: [...options, gone] };
}

/** The station the form starts on (chosenOf), kept with the name it had when chosen; what it opened on counts as chosen. */
export function useChosenStation(options: Place[], first: string, t: SessionsCopy) {
  const labelOf = (value: string) => options.find(p => p.value === value)?.label ?? "";
  const [chosen, setChosen] = useState(() => ({ value: first, label: labelOf(first) }));
  const { place, shown } = chosenOf(options, chosen.value, chosen.label, t);
  const value = place?.value ?? "";
  const label = place?.label ?? "";
  // Adjusted while rendering, as React has it for state that follows other state: no effect, no second paint with another station.
  if (!chosen.value && value) {
    setChosen({ value, label });
  }
  return { place, shown, choose: (v: string) => setChosen({ value: v, label: labelOf(v) }) };
}

/** A start over a door begins driven, in the station's default mode and start folder, and without Remote Control: nothing leaves the machine unasked. */
export const FIRST_LOCAL_DRIVE: Drive = { driven: true, mode: "", folder: "", remoteControl: false, reachableAs: "" };

/** The door's protocol whose start names the agent a session works as (#378). */
const REACHABLE_PROTOCOL = 3;

/** Whether a start over this door may name the session's agent: only a presence station's, on a door that speaks protocol 3. */
export const namesAgents = (door: LocalStation | null) => door?.boundary === "presence" && (door.protocol ?? 0) >= REACHABLE_PROTOCOL;

/**
 * Starts a session over a door: a driven one opens on its local page, any other says it started, through `onDone`; a refusal says why.
 * Never through the hub (#320, ADR 0065).
 */
export function useDoorStart(t: SessionsCopy, onDone: Say) {
  const router = useRouter();
  return async (door: LocalStation, prompt: string, drive: Drive, setPrompt: (p: string) => void) => {
    const r = await startLocal(door.name, prompt, namesAgents(door) ? drive : { ...drive, reachableAs: "" });
    if (!r.ok) {
      return () => onDone(false, `${t.failed} ${r.error}`);
    }
    return () => {
      setPrompt("");
      if (r.value.sessionId) {
        router.push(localPageOf(door.name, r.value.sessionId));
      }
      const started = fill(t.started, { name: r.value.name, station: door.name });
      const named = r.value.reachableAs;
      // the session starts all the same when Spanwire refuses the name; the person reads why
      onDone(
        !named || named.reachable,
        named && !named.reachable ? `${started}. ${fill(t.reachableNo, { name: named.name, reason: named.reason ?? "" })}` : started,
      );
    };
  };
}
