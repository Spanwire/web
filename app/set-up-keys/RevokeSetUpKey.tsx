// The confirmation before revoking a set-up key (#77): it adds no more stations, and the ones it added stay connected, listed here, each to
// be revoked on its own.
import { useState } from "react";
import { fill } from "@/components/fill";
import Link from "@/components/Link";
import { useToast } from "@/components/shell/Toasts";
import { DialogTitle } from "@/components/ui/dialog";
import { Confirm, Dialog } from "../sessions/SessionDialogs";
import { revokeKey, type SetUpKey } from "./set-up-keys";
import type { SetUpKeysCopy } from "./SetUpKeysView";

/** What revoking puts at stake: the stations the key added, which stay connected. */
export function RevokeStakes({ k, t }: { k: SetUpKey; t: SetUpKeysCopy }) {
  return (
    <div className="grid gap-2 text-sm">
      <p className="text-muted-foreground">{t.revokeBody}</p>
      {k.stations.length === 0 ? (
        <p className="text-muted-foreground">{t.revokeNone}</p>
      ) : (
        <>
          <p>{t.revokeStations}</p>
          <ul className="grid list-disc gap-1 pl-5">
            {k.stations.map(s => (
              <li key={s.id}>
                <Link href={`/sessions/${encodeURIComponent(s.id)}`} className="hover:underline">
                  {s.name}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** The dialog that asks before revoking `revoking`; the result is a toast, the list reads again on its own. */
export function RevokeSetUpKey({ revoking, onClose, t }: { revoking: SetUpKey | null; onClose: () => void; t: SetUpKeysCopy }) {
  const say = useToast();
  const [busy, setBusy] = useState(false);
  async function confirm(k: SetUpKey) {
    setBusy(true);
    const r = await revokeKey(k.id);
    setBusy(false);
    onClose();
    say(r.ok, r.ok ? fill(t.revoked, { name: k.name }) : `${t.failed} ${r.error}`);
  }
  return (
    <Dialog open={revoking !== null} onClose={onClose} labelledBy="revoke-key-h">
      {revoking && (
        <>
          <DialogTitle id="revoke-key-h">{fill(t.revokeTitle, { name: revoking.name })}</DialogTitle>
          <RevokeStakes k={revoking} t={t} />
          <Confirm keep={t.keep} onKeep={onClose} confirm={t.revokeConfirm} onConfirm={() => confirm(revoking)} busy={busy} />
        </>
      )}
    </Dialog>
  );
}
