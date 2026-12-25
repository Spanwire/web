// A person finishes a task its session never reported (#466, Spanwire ADR 0093): "Mark as done" or "Mark as failed", each asking first,
// with an optional line (where the result is, or why it didn't work). The task's page and a stalled card on the board share it.
import { useId, useState } from "react";
import { useToast } from "@/components/shell/Toasts";
import { Button } from "@/components/ui/button";
import { DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Dialog } from "../sessions/SessionDialogs";
import type { Done } from "../sessions/run-as";
import type { Outcome } from "./actions";
import type { TasksCopy } from "./board";

/** Finishing the task with this outcome and line: the action the page or the card holds. */
export type Finish = (outcome: Outcome, result: string) => Promise<Done<unknown>>;

/** The longest line the hub keeps with a finished task. */
const LINE_MAX = 2000;

/** The words of one outcome's question. */
export const finishWords = (outcome: Outcome, t: TasksCopy) =>
  outcome === "done"
    ? { title: t.finish.doneTitle, label: t.finish.doneLabel, confirm: t.finish.done, said: t.finish.markedDone }
    : { title: t.finish.failedTitle, label: t.finish.failedLabel, confirm: t.finish.failed, said: t.finish.markedFailed };

/** Keep, focused first, and the outcome's button. */
function AskButtons({ outcome, busy, onKeep, onFinish, t }: { outcome: Outcome; busy: boolean; onKeep: () => void; onFinish: () => void; t: TasksCopy }) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button type="button" variant="secondary" autoFocus onClick={onKeep}>
        {t.finish.keep}
      </Button>
      <Button type="button" variant={outcome === "done" ? "default" : "destructive"} disabled={busy} onClick={onFinish}>
        {finishWords(outcome, t).confirm}
      </Button>
    </div>
  );
}

type AskProps = { outcome: Outcome; finish: Finish; onClose: () => void; t: TasksCopy };

/** The question before finishing: what it does, the optional line, Keep first. */
function FinishAsk({ outcome, finish, onClose, t }: AskProps) {
  const id = useId();
  const say = useToast();
  const [line, setLine] = useState("");
  const [busy, setBusy] = useState(false);
  const w = finishWords(outcome, t);
  const go = async () => {
    setBusy(true);
    const r = await finish(outcome, line);
    setBusy(false);
    onClose();
    say(r.ok, r.ok ? w.said : r.error);
  };
  return (
    <>
      <DialogTitle id="task-finish">{w.title}</DialogTitle>
      <p className="text-sm">{t.finish.body}</p>
      <label htmlFor={id} className="grid gap-1.5 text-sm font-medium">
        {w.label}
        <Textarea id={id} value={line} maxLength={LINE_MAX} rows={3} onChange={e => setLine(e.target.value)} />
      </label>
      <AskButtons outcome={outcome} busy={busy} onKeep={onClose} onFinish={go} t={t} />
    </>
  );
}

/** "Mark as done" first, then "Mark as failed", and the question either opens. */
export function FinishButtons({ finish, small = false, t }: { finish: Finish; small?: boolean; t: TasksCopy }) {
  const size = small ? "sm" : "default";
  const [asking, setAsking] = useState<Outcome | null>(null);
  return (
    <>
      <Button size={size} onClick={() => setAsking("done")}>
        {t.finish.done}
      </Button>
      <Button size={size} variant="secondary" onClick={() => setAsking("failed")}>
        {t.finish.failed}
      </Button>
      <Dialog open={asking !== null} onClose={() => setAsking(null)} labelledBy="task-finish">
        {asking && <FinishAsk outcome={asking} finish={finish} onClose={() => setAsking(null)} t={t} />}
      </Dialog>
    </>
  );
}
