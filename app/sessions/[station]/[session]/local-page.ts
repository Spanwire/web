// The local page of one of this machine's stations' sessions (#320, ADR 0065): its source over the station's door, and its state as the
// door reports it. Nothing of it asks the hub.
import { useMemo } from "react";
import { useLocalStations } from "@/client/local";
import { localSession, localView, windowBridge } from "./local-source";
import type { State } from "./session-connection";
import type { SessionSource } from "./session-source";

/** The session's source and first state; undefined while its station's door hasn't reported, null when it has no such session. */
export function useLocalPage(station: string, session: string): { source: SessionSource; initial: State } | null | undefined {
  const stations = useLocalStations();
  const source = useMemo(() => localSession(station, session), [station, session]);
  if (!stations) {
    return null;
  }
  const door = windowBridge().stations()[station];
  const view = localView(station, door, session);
  if (!view) {
    // A door that reported its sessions without this one doesn't have it; one that hasn't reported yet may still.
    return door?.sessions ? null : undefined;
  }
  return { source, initial: { session: view, requests: view.requests } };
}
