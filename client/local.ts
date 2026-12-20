// This machine's stations, straight from their local doors, when the UI runs in Spanwire's app (#320, ADR 0065): what the app's bridge
// gives as window.spanwireNative.stations, and "spanwire:local" on window after every change (Spanwire/native). Nothing of them goes to the
// hub: they are read only here, and no call of client/hub.ts takes them.
import { useEffect, useState } from "react";

/** Where a station's sessions may go: to the hub, only its presence, or nowhere off its machine (station ADR 0017). */
export type Boundary = "connected" | "presence" | "local";

/** A session as a station's door reports it: what the station works out itself, its state and what it waits on included. */
export type DoorSession = {
  sessionId: string;
  shortId: string;
  name: string;
  status: string;
  state: string;
  stateReason: string;
  firstRequest: string | null;
  cwd: string;
  [more: string]: unknown;
};

/**
 * A send or search a session's agent made that the station holds until the person answers (door protocol 3, Spanwire #378): everything of it
 * that would leave, and `reason`, the text the Touch ID dialog shows. `touchId` says whether that dialog was offered too.
 */
export type Held = {
  id: string;
  sessionId: string;
  agent: string;
  kind: "send" | "search";
  to?: string[];
  person?: string;
  workspace?: string;
  text: string;
  inReplyTo?: string;
  metadata?: Record<string, unknown>;
  filters?: Record<string, string>;
  reason: string;
  touchId: boolean;
};

/** A station's door as the bridge gives it: its hello, its sessions, what it holds for approval, or why the door isn't open. */
export type DoorStation = {
  hello: {
    name: string;
    protocol?: number;
    boundary: Boundary;
    tokenPrefix?: string;
    version: string;
    approve?: boolean;
    [more: string]: unknown;
  } | null;
  sessions: DoorSession[] | null;
  pending?: Held[] | null;
  error: string | null;
};

/** One of this machine's stations, as the UI shows it. */
export type LocalStation = {
  name: string;
  /** Null while its door hasn't said hello. */
  boundary: Boundary | null;
  version: string | null;
  /** The door's protocol; null before its hello. Protocol 2 carries take_over and the token's prefix (Spanwire ADR 0076). */
  protocol: number | null;
  /** The prefix of the station's token as the hub shows it, which joins this station with its row on the hub; null for one without a token. */
  tokenPrefix: string | null;
  sessions: DoorSession[];
  /** What it holds for the person's approval (door protocol 3); empty on a station that holds nothing. */
  held: Held[];
  /** Whether it holds its sessions' sends for approval (hello's `approve`). */
  approves: boolean;
  needsYou: number;
  error: string | null;
  /** How the station starts a driven session: whether it allows bypassing permissions, and its default mode; null before its hello. */
  settings: { allowBypass: boolean; defaultMode: string } | null;
  /** Its door: opening until it says hello, open once it has, shut when it refused the app or can't be reached. */
  door: "opening" | "open" | "shut";
};

/** Where a door stands, from what the bridge has of it. */
function doorOf(d: DoorStation): LocalStation["door"] {
  if (d.error) {
    return "shut";
  }
  return d.hello ? "open" : "opening";
}

/** What a door's hello says of how its station starts driven sessions. */
function settingsOf(hello: DoorStation["hello"]): LocalStation["settings"] {
  const settings = hello?.settings as { allowBypass?: boolean; defaultMode?: string } | undefined;
  return hello ? { allowBypass: settings?.allowBypass ?? false, defaultMode: settings?.defaultMode ?? "auto" } : null;
}

/** The bridge's stations, by name. */
export function localStationsOf(doors: Record<string, DoorStation>): LocalStation[] {
  return Object.entries(doors)
    .map(([name, d]) => {
      const sessions = d.sessions ?? [];
      return {
        name,
        boundary: d.hello?.boundary ?? null,
        version: d.hello?.version ?? null,
        protocol: d.hello?.protocol ?? null,
        tokenPrefix: d.hello?.tokenPrefix ?? null,
        sessions,
        held: d.pending ?? [],
        approves: d.hello?.approve === true,
        needsYou: sessions.filter(s => s.state === "needs_you").length,
        error: d.error,
        settings: settingsOf(d.hello),
        door: doorOf(d),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** This machine's stations in Spanwire's app; null in a browser, which has no way to them. */
export function localStations(): LocalStation[] | null {
  const doors = typeof window === "undefined" ? undefined : window.spanwireNative?.stations;
  return doors ? localStationsOf(doors) : null;
}

/** The machine's platform in Spanwire's app; null in a browser. */
export function localPlatform(): "macos" | "windows" | "linux" | null {
  return (typeof window === "undefined" ? undefined : window.spanwireNative?.platform) ?? null;
}

/** This machine's stations, again after every change the bridge tells; null in a browser. */
export function useLocalStations(): LocalStation[] | null {
  const [stations, setStations] = useState(localStations);
  useEffect(() => {
    const changed = () => setStations(localStations());
    window.addEventListener("spanwire:local", changed);
    return () => window.removeEventListener("spanwire:local", changed);
  }, []);
  return stations;
}
