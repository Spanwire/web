// The Sessions page's dialogs: stopping sessions, revoking a station and closing a tmux leftover.
import type { Dispatch, ReactNode, SetStateAction } from "react";
import type { SessionView, SessionsList, StationView } from "@/client/types";
import { fill } from "@/components/fill";
import { Button } from "@/components/ui/button";
import { DialogContent, DialogTitle, Dialog as UiDialog } from "@/components/ui/dialog";
import { closeTmux, revoke } from "./actions";
import type { SessionsCopy } from "./copy";
import { sessionKey, stakeOf } from "./session-text";

/** Tells the person how an action went: a note when it worked, an error when it failed. */
export type Say = (ok: boolean, text: string) => void;
/** A tmux leftover about to be closed. */
export type Closing = { station: StationView; name: string };
type Busy = { busy: boolean; setBusy: (busy: boolean) => void };

/** Escape inside a part that handles it itself (data-keeps-escape, such as naming a group) leaves the dialog open. */
export function keepsEscape(e: KeyboardEvent) {
  if (e.target instanceof Element && e.target.closest("[data-keeps-escape]")) {
    e.preventDefault();
  }
}

/** A modal dialog (shadcn/ui, Radix: focus kept inside, Esc closes, focus returns) that opens while `open` is true. */
export function Dialog({
  open,
  onClose,
  labelledBy,
  wide = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  /** Wider: for a dialog of several parts. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <UiDialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent
        aria-labelledby={labelledBy}
        aria-describedby={undefined}
        onEscapeKeyDown={keepsEscape}
        className={wide ? "sm:max-w-[640px]" : "sm:max-w-[520px]"}
      >
        {open && children}
      </DialogContent>
    </UiDialog>
  );
}

/** What stopping puts at stake: for one session in a sentence, for several one line each. */
function Stakes({ toStop, t }: { toStop: SessionView[]; t: SessionsCopy }) {
  if (toStop.length === 1) {
    return <p>{stakeOf(toStop[0]!, t)}</p>;
  }
  return (
    <ul className="list-disc pl-5">
      {toStop.map(x => (
        <li key={sessionKey(x)}>
          <span className="font-medium">{x.name}</span>
          {": "}
          {stakeOf(x, t)}
        </li>
      ))}
    </ul>
  );
}

/** The buttons under a confirmation: keep things as they are (focused first), or go ahead. */
export function Confirm({
  keep,
  onKeep,
  confirm,
  onConfirm,
  busy,
}: {
  keep: string;
  onKeep: () => void;
  confirm: string;
  onConfirm: () => void;
  busy?: boolean;
}) {
  return (
    <div className="flex justify-end gap-2">
      <Button type="button" variant="secondary" autoFocus onClick={onKeep}>
        {keep}
      </Button>
      <Button type="button" variant="destructive" disabled={busy} onClick={onConfirm}>
        {confirm}
      </Button>
    </div>
  );
}

type StopProps = { toStop: SessionView[]; busy: boolean; onClose: () => void; onStop: () => void; t: SessionsCopy };

/** The confirmation before stopping one or more sessions, naming what each would lose. */
export function StopDialog({ toStop, busy, onClose, onStop, t }: StopProps) {
  const one = toStop.length === 1 ? toStop[0]! : null;
  const title = one ? fill(t.stopTitle, { name: one.name }) : fill(t.stopTitleMany, { n: toStop.length });
  const confirm = one ? fill(t.stopConfirm, { name: one.name }) : fill(t.stopConfirmMany, { n: toStop.length });
  return (
    <Dialog open={toStop.length > 0} onClose={onClose} labelledBy="stop-h">
      <DialogTitle id="stop-h">{title}</DialogTitle>
      <div className="grid gap-2 text-sm text-muted-foreground">
        <Stakes toStop={toStop} t={t} />
        <p>{t.stopKept}</p>
      </div>
      <Confirm keep={t.keepRunning} onKeep={onClose} confirm={confirm} onConfirm={onStop} busy={busy} />
    </Dialog>
  );
}

type RevokeProps = {
  revoking: StationView | null;
  setRevoking: (s: StationView | null) => void;
  setData: Dispatch<SetStateAction<SessionsList>>;
  say: Say;
  t: SessionsCopy;
};

/** The confirmation before revoking a station: it disappears from the page with its sessions once revoked. */
export function RevokeDialog({ revoking, setRevoking, setData, say, t }: RevokeProps) {
  async function confirm(station: StationView) {
    const r = await revoke(station.id);
    setRevoking(null);
    if (r.ok) {
      setData(d => ({ stations: d.stations.filter(s => s.id !== station.id), sessions: d.sessions.filter(x => x.stationId !== station.id) }));
    }
    say(r.ok, r.ok ? fill(t.revoked, { name: station.name }) : `${t.failed} ${r.error}`);
  }
  return (
    <Dialog open={revoking !== null} onClose={() => setRevoking(null)} labelledBy="revoke-h">
      {revoking && (
        <>
          <DialogTitle id="revoke-h">{fill(t.revokeTitle, { name: revoking.name })}</DialogTitle>
          <p className="text-sm text-muted-foreground">{t.revokeBody}</p>
          <Confirm
            keep={t.keepIt}
            onKeep={() => setRevoking(null)}
            confirm={fill(t.revokeConfirm, { name: revoking.name })}
            onConfirm={() => confirm(revoking)}
          />
        </>
      )}
    </Dialog>
  );
}

/** The buttons under a form: cancel, and submit (off while the form is sent). */
export function FormButtons({ cancel, onCancel, submit, pending }: { cancel: string; onCancel: () => void; submit: string; pending: boolean }) {
  return (
    <div className="flex justify-end gap-2">
      <Button type="button" variant="secondary" onClick={onCancel}>
        {cancel}
      </Button>
      <Button type="submit" disabled={pending}>
        {submit}
      </Button>
    </div>
  );
}

type CloseTmuxProps = { closing: Closing | null; setClosing: (c: Closing | null) => void; say: Say; t: SessionsCopy } & Busy;

/** The confirmation before closing a tmux leftover on a station. */
export function CloseTmuxDialog({ closing, setClosing, busy, setBusy, say, t }: CloseTmuxProps) {
  async function confirm(c: Closing) {
    setBusy(true);
    const r = await closeTmux({ stationId: c.station.id, name: c.name });
    setBusy(false);
    setClosing(null);
    say(r.ok, r.ok ? fill(t.tmuxClosed, { name: c.name }) : `${t.failed} ${r.error}`);
  }
  return (
    <Dialog open={closing !== null} onClose={() => setClosing(null)} labelledBy="tmux-h">
      {closing && (
        <>
          <DialogTitle id="tmux-h">{fill(t.closeTmuxTitle, { name: closing.name, station: closing.station.name })}</DialogTitle>
          <p className="text-sm text-muted-foreground">{t.closeTmuxBody}</p>
          <Confirm
            keep={t.keepIt}
            onKeep={() => setClosing(null)}
            confirm={fill(t.closeTmuxConfirm, { name: closing.name })}
            onConfirm={() => confirm(closing)}
            busy={busy}
          />
        </>
      )}
    </Dialog>
  );
}
