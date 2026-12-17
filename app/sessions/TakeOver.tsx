// Continue in Spanwire (#253), an action of a terminal session's ⋯ menu: asks first, since the claude in the terminal ends, then has the
// station take the session over as a driven one and opens its page once the station reports it driven.
import { useRouter } from "@/client/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { SessionView } from "@/client/types";
import { fill } from "@/components/fill";
import { ACTION_ICONS } from "@/components/icons";
import type { RowAction } from "@/components/RowMenu";
import { useToast } from "@/components/shell/Toasts";
import { Button } from "@/components/ui/button";
import { DialogTitle } from "@/components/ui/dialog";
import { takeOver } from "./actions";
import type { SessionsCopy } from "./copy";
import { Confirm, Dialog } from "./SessionDialogs";
import { sessionHref } from "./session-text";

/** Whether the session runs outside Spanwire (in a terminal or with --bg) and could continue in it now. */
const takeable = (x: SessionView) => x.kind !== "driven" && !(x.status === "busy" && !x.stopped);

/** The ⋯ menu's "Continue in Spanwire" and its dialog; no action for a driven session or one in the middle of a turn. */
export function useTakeOver(x: SessionView, t: SessionsCopy): { action: RowAction | false; dialog: ReactNode } {
  const say = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const driven = x.kind === "driven";
  // The station answers before its next snapshot says the session is driven; its page opens once the row has heard.
  useEffect(() => {
    if (opening && driven) {
      router.push(sessionHref(x));
    }
  }, [opening, driven, router, x]);
  async function run() {
    setBusy(true);
    const r = await takeOver({ stationId: x.stationId, sessionId: x.sessionId });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setOpen(false);
    say(true, fill(t.takeOverDone, { name: x.name }));
    setOpening(true);
  }
  const close = () => {
    setOpen(false);
    setError(null);
  };
  const dialog = (
    <Dialog open={open} onClose={close} labelledBy="take-over-h">
      <DialogTitle id="take-over-h">{fill(t.takeOverTitle, { name: x.name })}</DialogTitle>
      <TakeOverBody x={x} error={error} t={t} />
      {x.stationTakesOver && x.inRoots ? (
        <Confirm keep={t.keepIt} onKeep={close} confirm={t.takeOver} onConfirm={run} busy={busy} />
      ) : (
        <div className="flex justify-end">
          <Button type="button" variant="secondary" autoFocus onClick={close}>
            {t.close}
          </Button>
        </div>
      )}
    </Dialog>
  );
  return { action: takeable(x) && { label: t.takeOver, icon: ACTION_ICONS.to, disabled: !x.stationOnline, onSelect: () => setOpen(true) }, dialog };
}

/** Why the session can't continue in Spanwire (its station needs an update, or no station's folders hold it), else what happens then. */
function why(x: SessionView, t: SessionsCopy): string {
  if (!x.stationTakesOver) {
    return fill(t.takeOverUpdate, { station: x.station });
  }
  return x.inRoots ? t.takeOverBody : fill(t.takeOverOutside, { folder: x.cwd, station: x.station, roots: x.stationRoots.join(", ") });
}

/** What happens to the terminal, or why it can't continue in Spanwire; the error of the last try. */
function TakeOverBody({ x, error, t }: { x: SessionView; error: string | null; t: SessionsCopy }) {
  return (
    <div className="grid gap-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">
      <p>{why(x, t)}</p>
      {error && (
        <p role="alert" className="text-destructive">
          {t.failed} {error}
        </p>
      )}
    </div>
  );
}
