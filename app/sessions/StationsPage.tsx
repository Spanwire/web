// The Stations page's two shapes (ADR 0059): every station, as one table (their sessions are in the side bar); and one station, its card,
// and its sessions. SessionsView holds what they share.
import type { SessionsCopy } from "./copy";
import type { Body } from "./SessionsView";
import { AllSessions } from "./SessionsTable";
import { Stations } from "./StationParts";
import { StationUpdates } from "./StationUpdates";
import { StationsTable } from "./StationsTable";
import { HeldSends } from "./HeldSends";
import { ThisMac } from "./ThisMac";

/** The sessions' table with what it does: stop, wake and remove, one or the selected. */
function SessionsPart({ b }: { b: Body }) {
  return (
    <AllSessions
      {...b.table}
      live={b.live === "live"}
      onStop={b.d.setToStop}
      onWake={b.d.setWaking}
      onRemove={b.onRemove}
      onRemoveMany={b.removeMany}
      onArchiveMany={b.onArchiveMany}
    />
  );
}

/**
 * The page of every station: one table of them, in Spanwire's app with this machine's joined in (#364), or how to add the first; then the
 * sessions on this machine's stations. What those hold for the person's approval comes first (#378).
 */
export function EveryStation({ b, t }: { b: Body; t: SessionsCopy }) {
  const { data } = b;
  return (
    <>
      <HeldSends stations={b.doors} t={t} />
      <StationUpdates stations={data.stations} read={b.reconnect} all t={t} />
      {data.stations.length || b.doors?.length ? (
        <StationsTable
          stations={data.stations}
          doors={b.doors}
          sessions={data.sessions}
          now={b.now}
          t={t}
          onStartHere={key => b.d.setStarting(key)}
          {...b.stationActs}
        />
      ) : (
        <Stations stations={data.stations} now={b.now} t={t} {...b.stationActs} />
      )}
      <ThisMac stations={b.doors} t={t} />
    </>
  );
}

/** One station's page: its card and its sessions; a presence-only station's card says why it shows none (ADR 0065). */
export function OneStation({ b, t }: { b: Body; t: SessionsCopy }) {
  const { data } = b;
  return (
    <>
      <StationUpdates stations={data.stations} read={b.reconnect} t={t} />
      <Stations stations={data.stations} now={b.now} t={t} single {...b.stationActs} />
      {data.stations.length > 0 && data.stations[0]?.boundary !== "presence" && <SessionsPart b={b} />}
    </>
  );
}
