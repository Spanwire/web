// A station's new install command (#273): the Sessions page asks first, since the new token replaces the old one at once, then shows the
// command once, like after adding a station.
import { useState } from "react";
import type { StationView } from "@/client/types";
import { fill } from "@/components/fill";
import { DialogTitle } from "@/components/ui/dialog";
import { reissue } from "./actions";
import { InstallCommand } from "./AddStation";
import type { SessionsCopy } from "./copy";
import { Confirm, Dialog } from "./SessionDialogs";

type Made = { name: string; install: string };

/** The question before a new install command: what happens to the old token, and to the station if it is connected. */
function Ask({
  station,
  t,
  onKeep,
  onConfirm,
  busy,
  error,
}: {
  station: StationView;
  t: SessionsCopy;
  onKeep: () => void;
  onConfirm: () => void;
  busy: boolean;
  error: string | null;
}) {
  return (
    <>
      <p className="text-sm text-muted-foreground">{station.online ? t.reissueBodyOnline : t.reissueBody}</p>
      {error && (
        <p role="alert" className="text-destructive">
          {t.failed} {error}
        </p>
      )}
      <Confirm keep={t.cancel} onKeep={onKeep} confirm={t.reissueConfirm} onConfirm={onConfirm} busy={busy} />
    </>
  );
}

/** The dialog that gives `reissuing` a new token and shows its install command once. */
export function ReissueDialog({
  reissuing,
  setReissuing,
  t,
}: {
  reissuing: StationView | null;
  setReissuing: (s: StationView | null) => void;
  t: SessionsCopy;
}) {
  const [made, setMade] = useState<Made | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => {
    setMade(null);
    setError(null);
    setReissuing(null);
  };
  async function confirm(station: StationView) {
    setBusy(true);
    const r = await reissue(station.id);
    setBusy(false);
    if (r.ok) {
      setMade(r.value);
    } else {
      setError(r.error);
    }
  }
  return (
    <Dialog open={reissuing !== null} onClose={close} labelledBy="reissue-h">
      {reissuing && (
        <>
          <DialogTitle id="reissue-h">{fill(made ? t.reissuedTitle : t.reissueTitle, { name: reissuing.name })}</DialogTitle>
          {made ? (
            <InstallCommand made={made} close={close} t={t} />
          ) : (
            <Ask station={reissuing} t={t} onKeep={close} onConfirm={() => confirm(reissuing)} busy={busy} error={error} />
          )}
        </>
      )}
    </Dialog>
  );
}
