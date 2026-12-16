// Notifications on this device (ADR 0064): turns Web Push on or off for the browser it runs in, sends the test notification, and on an
// iPhone or iPad in a Safari tab, where push can't work, says how to add Spanwire to the Home Screen first. What it does is push.ts's.
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import type { Act, Push, PushCopy, PushState } from "./push";

/** What the card says under its title for a state, or null where the buttons say it. */
function note(t: PushCopy, state: PushState): string | null {
  const notes: Partial<Record<PushState, string>> = { unsupported: t.unsupported, serverOff: t.serverOff, denied: t.denied };
  return notes[state] ?? null;
}

/** The card's buttons and status for a device that can have push. */
function Controls({ t, state, busy, act }: { t: PushCopy; state: PushState; busy: boolean; act: (what: Act) => void }) {
  if (state !== "on" && state !== "off") {
    return null;
  }
  return (
    <div className="flex flex-wrap items-baseline gap-3">
      <span data-testid="push-state" className="text-data">
        {state === "on" ? t.on : t.off}
      </span>
      {state === "on" ? (
        <>
          <Button variant="outline" disabled={busy} onClick={() => act("test")}>
            <Icon icon={ACTION_ICONS.send} />
            {t.test}
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => act("off")}>
            <Icon icon={ACTION_ICONS.notifyOff} />
            {t.turnOff}
          </Button>
        </>
      ) : (
        <Button disabled={busy} onClick={() => act("on")}>
          <Icon icon={ACTION_ICONS.notifyOn} />
          {t.turnOn}
        </Button>
      )}
    </div>
  );
}

/** The person's notifications on the device this page runs on. */
export function PushCard({ t, push }: { t: PushCopy; push: Push }) {
  const { state, busy, act } = push;
  const text = note(t, state);
  return (
    <Card data-testid="push-card">
      <CardTitle>{t.title}</CardTitle>
      <CardDescription>{t.intro}</CardDescription>
      {state === "ios" && (
        <div className="grid gap-1">
          <p className="font-medium">{t.iosTitle}</p>
          <p className="text-data">{t.iosSteps}</p>
        </div>
      )}
      {text && <output className="text-data">{text}</output>}
      <Controls t={t} state={state} busy={busy} act={act} />
    </Card>
  );
}
