// Stations with an update to install, for the tests of updating them (#67).
import type { StationView } from "@/client/types";

type SelfUpdate = StationView["selfUpdate"];

/** The newer release, and the command that installs it by hand. */
export const UPDATE: NonNullable<StationView["update"]> = { latest: "0.17.1", command: "curl -fsSL https://spanwire.app/station.sh | sh" };

/** A station that was never asked and can be. */
export const NEVER_ASKED: SelfUpdate = {
  ...{ by: "homebrew", state: null, askedAt: null, givesUpAt: null, endedAt: null },
  ...{ from: null, message: null, output: null, blocked: null },
};

/** An update asked for at `askedAt`, as far as `state` says. */
export const asked = (state: NonNullable<SelfUpdate["state"]>, askedAt = "2026-12-26T10:00:00.000Z"): Partial<SelfUpdate> => ({
  ...{ state, askedAt, from: "0.16.0", blocked: state === "running" ? "running" : null },
  givesUpAt: new Date(Date.parse(askedAt) + 10 * 60_000).toISOString(),
});

/** A station named after its id that is behind the latest release. */
export const updatable = (id: string, selfUpdate: Partial<SelfUpdate> = {}, more: Partial<StationView> = {}) =>
  ({ id, name: id, online: true, host: { version: "0.16.0" }, update: UPDATE, selfUpdate: { ...NEVER_ASKED, ...selfUpdate }, ...more }) as StationView;
