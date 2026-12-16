// The dialogs of a session's Wake and Remove (#204), and of removing the selected sessions (#277), which never discards and names the
// sessions it kept. Wake takes a message and resumes the session with it. Remove asks first; when the
// station refuses because the worktree has work that isn't pushed, it shows what would be lost and offers "Remove anyway", which asks once
// more, naming what is discarded, before it sends the station's discard value. Nothing is ever discarded without that second yes.
import { useState, type FormEvent } from "react";
import type { Removal, SessionView } from "@/client/types";
import { fill } from "@/components/fill";
import { Button } from "@/components/ui/button";
import { DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { remove, wake } from "./actions";
import type { SessionsCopy } from "./copy";
import { Confirm, Dialog, FormButtons, type Say } from "./SessionDialogs";
import { discardsOf, removeEach, removedNote, removeManyConfirm, removeManyTitle } from "./session-text";

/** A removal the station refused: what would be lost, and the value that discards it. */
export type Refused = Extract<Removal, { removed: false }>;

/** A session being removed: asked first, refused with what would be lost, or about to be removed with that discarded. */
export type Removing = {
  session: SessionView;
  /** Whether its station removes sessions; an older one is to be updated first. */
  removes: boolean;
  step: "confirm" | "refused" | "discard";
  refusal: Refused | null;
  error: string | null;
};

/** The error of the last try, as an alert. */
function Failure({ error, t }: { error: string | null; t: SessionsCopy }) {
  if (!error) {
    return null;
  }
  return (
    <p role="alert" className="text-destructive">
      {t.failed} {error}
    </p>
  );
}

/** The message a wake gives the session as its next turn. */
function MessageField({ message, setMessage, maxText, t }: { message: string; setMessage: (m: string) => void; maxText: number; t: SessionsCopy }) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[0.8125rem] font-medium">{t.wakeLabel}</span>
      <Textarea
        name="message"
        required
        autoFocus
        className="min-h-24 resize-y"
        placeholder={t.wakePlaceholder}
        value={message}
        maxLength={maxText}
        onChange={e => setMessage(e.target.value)}
      />
    </label>
  );
}

/** The form that wakes one session with a message; the dialog closes once it is woken, and the page says so. */
function WakeForm({ session, onClose, say, maxText, t }: { session: SessionView; onClose: () => void; say: Say; maxText: number; t: SessionsCopy }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    const r = await wake({ stationId: session.stationId, sessionId: session.sessionId, message });
    setPending(false);
    setError(r.ok ? null : r.error);
    if (r.ok) {
      onClose();
      say(true, fill(t.woken, { name: session.name }));
    }
  }
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <p className="text-sm text-muted-foreground">{t.wakeBody}</p>
      <MessageField message={message} setMessage={setMessage} maxText={maxText} t={t} />
      <Failure error={error} t={t} />
      <FormButtons cancel={t.cancel} onCancel={onClose} submit={fill(t.wakeConfirm, { name: session.name })} pending={pending || !message.trim()} />
    </form>
  );
}

type WakeProps = { waking: SessionView | null; setWaking: (x: SessionView | null) => void; say: Say; maxText: number; t: SessionsCopy };

/** The dialog that wakes a session while `waking` names one. */
export function WakeDialog({ waking, setWaking, say, maxText, t }: WakeProps) {
  return (
    <Dialog open={waking !== null} onClose={() => setWaking(null)} labelledBy="wake-h">
      {waking && (
        <>
          <DialogTitle id="wake-h">{fill(t.wakeTitle, { name: waking.name })}</DialogTitle>
          <WakeForm key={waking.sessionId} session={waking} onClose={() => setWaking(null)} say={say} maxText={maxText} t={t} />
        </>
      )}
    </Dialog>
  );
}

/** What removing anyway would discard, one line each, and the station's own words. */
function Discards({ refusal, t }: { refusal: Refused; t: SessionsCopy }) {
  return (
    <>
      <ul className="list-disc pl-5">
        {discardsOf(refusal, t).map(line => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {refusal.reason && <p>{fill(t.stationSaid, { reason: refusal.reason })}</p>}
    </>
  );
}

type RemoveProps = { removing: Removing | null; setRemoving: (r: Removing | null) => void; say: Say; t: SessionsCopy };

/**
 * Sends the removal (with the discard value only on the last step); closes and says so once removed, goes to the refusal when the station
 * refused (again: the worktree may have changed since), or shows the error.
 */
async function removeNow(r: Removing, p: RemoveProps, setBusy: (b: boolean) => void) {
  setBusy(true);
  const discardUnpushed = r.step === "discard" ? r.refusal?.discardUnpushed : undefined;
  const done = await remove({ stationId: r.session.stationId, sessionId: r.session.sessionId, ...(discardUnpushed ? { discardUnpushed } : {}) });
  setBusy(false);
  if (!done.ok) {
    p.setRemoving({ ...r, error: done.error });
    return;
  }
  if (!done.value.removed) {
    p.setRemoving({ ...r, step: "refused", refusal: done.value, error: null });
    return;
  }
  p.setRemoving(null);
  p.say(true, fill(p.t.removed, { name: r.session.name }));
}

type StepProps = { r: Removing; p: RemoveProps; busy: boolean; setBusy: (b: boolean) => void };

/** An older station: nothing to do here but update it. */
function UpdateFirst({ r, p }: StepProps) {
  return (
    <>
      <DialogTitle id="remove-h">{fill(p.t.removeTitle, { name: r.session.name })}</DialogTitle>
      <p className="text-sm text-muted-foreground">{fill(p.t.removeUpdateStation, { station: r.session.station })}</p>
      <div className="flex justify-end">
        <Button type="button" variant="secondary" autoFocus onClick={() => p.setRemoving(null)}>
          {p.t.close}
        </Button>
      </div>
    </>
  );
}

/** The first question: remove it, as far as that is safe. */
function AskRemove({ r, p, busy, setBusy }: StepProps) {
  const { t } = p;
  return (
    <>
      <DialogTitle id="remove-h">{fill(t.removeTitle, { name: r.session.name })}</DialogTitle>
      <div className="grid gap-2 text-sm text-muted-foreground">
        <p>{t.removeBody}</p>
        <Failure error={r.error} t={t} />
      </div>
      <Confirm
        keep={t.keepIt}
        onKeep={() => p.setRemoving(null)}
        confirm={fill(t.removeConfirm, { name: r.session.name })}
        onConfirm={() => removeNow(r, p, setBusy)}
        busy={busy}
      />
    </>
  );
}

/** The station refused: what would be lost, and "Remove anyway", which only leads to the last question. */
function Refusal({ r, refusal, p }: StepProps & { refusal: Refused }) {
  const { t } = p;
  return (
    <>
      <DialogTitle id="remove-h">{fill(t.removeRefusedTitle, { name: r.session.name })}</DialogTitle>
      <div className="grid gap-2 text-sm text-muted-foreground">
        <p>{t.removeRefusedBody}</p>
        <Discards refusal={refusal} t={t} />
      </div>
      <Confirm
        keep={t.keepIt}
        onKeep={() => p.setRemoving(null)}
        confirm={t.removeAnyway}
        onConfirm={() => p.setRemoving({ ...r, step: "discard", error: null })}
      />
    </>
  );
}

/** The last question, naming what is discarded; only its yes sends the discard value. */
function AskDiscard({ r, refusal, p, busy, setBusy }: StepProps & { refusal: Refused }) {
  const { t } = p;
  return (
    <>
      <DialogTitle id="remove-h">{fill(t.discardTitle, { name: r.session.name })}</DialogTitle>
      <div className="grid gap-2 text-sm text-muted-foreground">
        <p>{t.discardBody}</p>
        <Discards refusal={refusal} t={t} />
        <Failure error={r.error} t={t} />
      </div>
      <Confirm
        keep={t.keepIt}
        onKeep={() => p.setRemoving(null)}
        confirm={fill(t.discardConfirm, { name: r.session.name })}
        onConfirm={() => removeNow(r, p, setBusy)}
        busy={busy}
      />
    </>
  );
}

/** The dialog's title, body and buttons for the step the removal is at. */
function RemoveStep({ r, p }: { r: Removing; p: RemoveProps }) {
  const [busy, setBusy] = useState(false);
  const step = { r, p, busy, setBusy };
  if (!r.removes) {
    return <UpdateFirst {...step} />;
  }
  if (r.refusal && r.step === "refused") {
    return <Refusal {...step} refusal={r.refusal} />;
  }
  if (r.refusal && r.step === "discard") {
    return <AskDiscard {...step} refusal={r.refusal} />;
  }
  return <AskRemove {...step} />;
}

/** The dialog that removes a stopped session while `removing` names one. */
export function RemoveDialog(p: RemoveProps) {
  return (
    <Dialog open={p.removing !== null} onClose={() => p.setRemoving(null)} labelledBy="remove-h">
      {p.removing && <RemoveStep r={p.removing} p={p} />}
    </Dialog>
  );
}

/** The sessions' names, one line each. */
function Names({ sessions }: { sessions: SessionView[] }) {
  return (
    <ul className="list-disc pl-5">
      {sessions.map(x => (
        <li key={x.sessionId} className="font-medium text-foreground">
          {x.name}
        </li>
      ))}
    </ul>
  );
}

type RemoveManyProps = { toRemove: SessionView[]; setToRemove: (x: SessionView[]) => void; onDone: () => void; say: Say; t: SessionsCopy };

/** The confirmation before removing the selected stopped sessions, naming them; it removes them and says how it went. */
export function RemoveManyDialog({ toRemove, setToRemove, onDone, say, t }: RemoveManyProps) {
  const [busy, setBusy] = useState(false);
  async function removeNow() {
    setBusy(true);
    const note = removedNote(await removeEach(toRemove, x => remove({ stationId: x.stationId, sessionId: x.sessionId }), t), t);
    setBusy(false);
    setToRemove([]);
    onDone();
    say(note.ok, note.text);
  }
  return (
    <Dialog open={toRemove.length > 0} onClose={() => setToRemove([])} labelledBy="remove-many-h">
      <DialogTitle id="remove-many-h">{removeManyTitle(toRemove, t)}</DialogTitle>
      <div className="grid gap-2 text-sm text-muted-foreground">
        <Names sessions={toRemove} />
        <p>{t.removeManyBody}</p>
      </div>
      <Confirm keep={t.keepIt} onKeep={() => setToRemove([])} confirm={removeManyConfirm(toRemove, t)} onConfirm={removeNow} busy={busy} />
    </Dialog>
  );
}
