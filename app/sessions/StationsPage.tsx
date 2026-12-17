// The Stations page's two shapes (ADR 0059): every station, as one table (their sessions are in the side bar); and one station, its card,
// and its sessions. SessionsView holds what they share.
import type { SessionsCopy } from "./copy";
import type { Body } from "./SessionsView";
import { AllSessions } from "./SessionsTable";
import { Stations } from "./StationParts";
import { StationsTable } from "./StationsTable";

/** The sessions' table with what it does: stop, wake and remove, one or the selected. */
function SessionsPart({ b }: { b: Body }) {
  return <AllSessions {...b.table} live={b.live === "live"} onStop={b.d.setToStop} onWake={b.d.setWaking} onRemove={b.onRemove} onRemoveMany={b.removeMany} />;
}

/** The page of every station: the table of them, or how to add the first. */
export function EveryStation({ b, t }: { b: Body; t: SessionsCopy }) {
  const { data } = b;
  if (!data.stations.length) {
    return <Stations stations={data.stations} now={b.now} t={t} {...b.stationActs} />;
  }
  return <StationsTable stations={data.stations} sessions={data.sessions} now={b.now} t={t} {...b.stationActs} />;
}

/** One station's page: its card and its sessions; a presence-only station's card says why it shows none (ADR 0065). */
export function OneStation({ b, t }: { b: Body; t: SessionsCopy }) {
  const { data } = b;
  return (
    <>
      <Stations stations={data.stations} now={b.now} t={t} single {...b.stationActs} />
      {data.stations.length > 0 && data.stations[0]?.boundary !== "presence" && <SessionsPart b={b} />}
    </>
  );
}
