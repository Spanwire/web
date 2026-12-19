// Continue in Spanwire for a session of this machine (#366): as for a hub session (#253, TakeOver.tsx), asks first, since the claude in the
// terminal ends, then has the station take it over as a driven one, over its door (local protocol 2), and opens its local page once the door
// reports it driven. Nothing of it goes to the hub.
import { useEffect, useState } from "react";
import type { DoorSession, LocalStation } from "@/client/local";
import { useRouter } from "@/client/navigation";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { useToast } from "@/components/shell/Toasts";
import { Button } from "@/components/ui/button";
import { DialogTitle } from "@/components/ui/dialog";
import type { SessionsCopy } from "./copy";
import { localTakeable, takeOverLocal } from "./local-take-over";
import { localPageOf } from "./local-start";
import { Confirm, Dialog } from "./SessionDialogs";

/** The take-over's state: the dialog, the request, and the page to open once the session is driven. */
function useLocalTakeOver(door: LocalStation, x: DoorSession, t: SessionsCopy) {
  const say = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  // The station answers before its next session list says the session is driven; its page opens once the row has heard.
  const driven = x.kind === "driven";
  useEffect(() => {
    if (opening && driven) {
      router.push(localPageOf(door.name, x.sessionId));
    }
  }, [opening, driven, router, door.name, x.sessionId]);
  async function run() {
    setBusy(true);
    const r = await takeOverLocal(door.name, x.sessionId);
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setOpen(false);
    say(true, fill(t.takeOverDone, { name: x.name || x.shortId }));
    setOpening(true);
  }
  const close = () => (setOpen(false), setError(null));
  return { open, setOpen, busy, error, run, close };
}

/** The row's Continue in Spanwire and its dialog; nothing for a driven session, one in the middle of a turn, or on a door without take_over. */
export function LocalTakeOver({ door, x, t }: { door: LocalStation; x: DoorSession; t: SessionsCopy }) {
  const s = useLocalTakeOver(door, x, t);
  if (!localTakeable(door, x)) {
    return null;
  }
  const name = x.name || x.shortId;
  return (
    <>
      <Button type="button" size="sm" variant="secondary" onClick={() => s.setOpen(true)}>
        <Icon icon={ACTION_ICONS.to} />
        {t.takeOver}
      </Button>
      <Dialog open={s.open} onClose={s.close} labelledBy={`take-over-${x.sessionId}`}>
        <DialogTitle id={`take-over-${x.sessionId}`}>{fill(t.takeOverTitle, { name })}</DialogTitle>
        <div className="grid gap-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">
          <p>{t.takeOverBody}</p>
          {s.error && (
            <p role="alert" className="text-destructive">
              {t.failed} {s.error}
            </p>
          )}
        </div>
        <Confirm keep={t.keepIt} onKeep={s.close} confirm={t.takeOver} onConfirm={s.run} busy={s.busy} />
      </Dialog>
    </>
  );
}
