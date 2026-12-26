// Waking a switched-off machine (#61, Spanwire/spanwire#322): a Wake button on a station whose machine can be woken, "Waking…" with the
// time since it was asked while the wake-up is in flight, and the sentence and Wake again once it failed. The long texts — the causes and
// the hub's reason a machine can't be woken — only on the station's own page (full). The hub sends the wake-up packet from an online
// station in the machine's network; this control only asks and reports.
import { useState } from "react";
import type { StationView } from "@/client/types";
import { fill } from "@/components/fill";
import { Button } from "@/components/ui/button";
import { wakeMachine } from "./actions";
import type { SessionsCopy } from "./copy";
import { since } from "./session-text";

type Props = { s: StationView | null; t: SessionsCopy; now: number; full?: boolean };

/** The wake control of one station: nothing when it is online, the row has no hub station, or (short) it can't be woken; else the button,
 * "Waking…" with the time since it was asked, or the failed sentence with Wake again. With full, the causes and the hub's reason too. */
export function StationWake({ s, t, now, full = false }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const w = s?.wake;
  if (!s || !w || w.blocked === "online") {
    return null;
  }
  const ask = async () => {
    setError(null);
    setPending(true);
    const r = await wakeMachine(s.id);
    setPending(false);
    if (!r.ok) {
      setError(r.error);
    }
  };
  const button = (label: string, text: string) => (
    <Button type="button" size="sm" variant="secondary" aria-label={label} disabled={pending} onClick={ask}>
      {text}
    </Button>
  );
  let body;
  if (w.state === "waking") {
    body = (
      <span className="text-xs text-muted-foreground">
        <span aria-live="polite">{t.wakeMachineWaking}</span>
        {w.askedAt !== null ? ` ${fill(t.wakeMachineAsked, { ago: since(now, w.askedAt, t) })}` : ""}
      </span>
    );
  } else if (w.blocked !== null) {
    if (!full) {
      return null;
    }
    body = <span className="text-xs text-muted-foreground">{t.wakeMachineBlocked[w.blocked]}</span>;
  } else if (w.state === "failed") {
    body = (
      <span className="grid gap-1 text-xs text-muted-foreground">
        <span>
          {t.wakeMachineFailed}
          {full ? ` ${t.wakeMachineCauses}` : ""}
        </span>
        {button(fill(t.wakeMachineAgainNamed, { name: s.name }), t.wakeMachineAgain)}
      </span>
    );
  } else {
    body = button(fill(t.wakeMachineNamed, { name: s.name }), t.wakeMachine);
  }
  return (
    <span className="grid max-w-72 gap-1 whitespace-normal">
      {body}
      {error !== null && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
