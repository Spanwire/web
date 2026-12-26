// Updating stations from the page (#67): what the table and a station's card show of it (whether it is being updated, before whether it is
// online; that it failed; the Update button), and above them Update all with what a screen reader hears. The station's own page has the
// rest (UpdateNotice.tsx).
import type { StationView } from "@/client/types";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { SessionsCopy } from "./copy";
import { canUpdate, isUpdating } from "./station-update";
import { useReadAtGiveUp, useStationUpdate, useUpdateAll } from "./useStationUpdates";

type Of = { s: StationView; t: SessionsCopy };

/** Whether the station is being updated, else whether it is online: an update takes it offline for a moment, which is no failure. */
export function StatusBadge({ s, t }: Of) {
  if (isUpdating(s)) {
    return (
      <Badge variant="warning" dot data-testid="station-updating">
        {t.updating}
      </Badge>
    );
  }
  return (
    <Badge variant={s.online ? "success" : "neutral"} dot>
      {s.online ? t.online : t.offline}
    </Badge>
  );
}

/** The badge of a station behind the latest release (#487): that its update failed, else the newer version; nothing while it is updated. */
export function UpdateBadge({ s, t }: Of) {
  if (isUpdating(s)) {
    return null;
  }
  if (s.selfUpdate.state === "failed") {
    return (
      <Badge variant="destructive" data-testid="station-update-failed">
        {t.updateFailed}
      </Badge>
    );
  }
  if (!s.update) {
    return null;
  }
  return (
    <Badge variant="warning" data-testid="station-update">
      {fill(t.updateAvailable, { version: s.update.latest })}
    </Badge>
  );
}

/** The Update button, for a station that can be asked; nothing for any other. */
export function UpdateButton({ s, t }: Of) {
  const { pending, ask } = useStationUpdate(s, t);
  if (!canUpdate(s)) {
    return null;
  }
  return (
    <Button type="button" size="sm" variant="secondary" aria-label={fill(t.updateNamed, { name: s.name })} disabled={pending} onClick={ask}>
      <Icon icon={ACTION_ICONS.refresh} />
      {t.update}
    </Button>
  );
}

/** Update all, once two stations can be asked, and which one it is at. */
function UpdateAll({ stations, t }: { stations: StationView[]; t: SessionsCopy }) {
  const { count, turn, start } = useUpdateAll(stations, t);
  if (!turn && count < 2) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
      <Button type="button" size="sm" variant="secondary" disabled={turn !== null} onClick={start}>
        <Icon icon={ACTION_ICONS.refresh} />
        {fill(t.updateAll, { n: turn?.total ?? count })}
      </Button>
      {turn && <span className="text-sm text-muted-foreground">{fill(t.updateAllTurn, turn)}</span>}
    </div>
  );
}

/** What stands above the stations: Update all on the page of every station, and, for a screen reader, which ones are being updated. */
export function StationUpdates({ stations, read, all = false, t }: { stations: StationView[]; read: () => void; all?: boolean; t: SessionsCopy }) {
  useReadAtGiveUp(stations, read);
  const names = stations.filter(isUpdating).map(s => s.name);
  return (
    <>
      {all && <UpdateAll stations={stations} t={t} />}
      <output aria-live="polite" className="sr-only">
        {names.length > 0 && fill(t.updatingNamed, { names: names.join(", ") })}
      </output>
    </>
  );
}
