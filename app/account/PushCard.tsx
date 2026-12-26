// Notifications on this device (ADR 0064, Spanwire/spanwire#464): turns Web Push on or off for the browser it runs in, sends the test
// notification, and on an iPhone or iPad in a Safari tab, where push can't work, says how to add Spanwire to the Home Screen first. In
// Spanwire's iPhone app with notifications, the app's bridge does the turning, and the hub's devices are listed with their Remove.
// What it does is push.ts's; the app's half of it is apple.ts's.
import { useDates } from "next-app-kit-ui";
import { useState } from "react";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { DialogTitle } from "@/components/ui/dialog";
import { Confirm, Dialog } from "../sessions/SessionDialogs";
import type { PushDevice } from "./apple";
import { kindName, type Act, type Push, type PushCopy, type PushState } from "./push";

/** What the card says under its title for a state, or null where the buttons say it. */
function note(t: PushCopy, state: PushState): string | null {
  const notes: Partial<Record<PushState, string>> = { unsupported: t.unsupported, serverOff: t.serverOff, denied: t.denied };
  return notes[state] ?? null;
}

/** The card's buttons and status for a device that can have push: the browser's Web Push, or the app's bridge (appOn, appOff). */
function Controls({ t, state, busy, act }: { t: PushCopy; state: PushState; busy: boolean; act: (what: Act, device?: PushDevice) => void }) {
  const on = state === "on" || state === "appOn";
  const off = state === "off" || state === "appOff";
  if (!on && !off) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-baseline gap-3">
      <span data-testid="push-state" className="text-data">
        {on ? t.on : t.off}
      </span>
      {on ? (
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

/** One of the hub's devices: its kind, whether it is this device, since when it has been on, and its Remove. */
function DeviceRow({
  t,
  when,
  device,
  mine,
  busy,
  onRemove,
}: {
  t: PushCopy;
  when: (at: string) => string;
  device: PushDevice;
  mine: boolean;
  busy: boolean;
  onRemove: (device: PushDevice) => void;
}) {
  const name = kindName(t, device);
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <span className="flex items-baseline gap-2">
        <span className="text-data">{name}</span>
        {mine && <Badge variant="neutral">{t.thisDevice}</Badge>}
      </span>
      <span className="flex items-baseline gap-2">
        <span className="text-data text-muted-foreground">{fill(t.since, { when: when(device.createdAt) })}</span>
        <Button variant="ghost" disabled={busy} aria-label={fill(t.removeDevice, { name })} onClick={() => onRemove(device)}>
          {t.remove}
        </Button>
      </span>
    </li>
  );
}

/** The person's notifications on the device this page runs on. */
export function PushCard({ t, push }: { t: PushCopy; push: Push }) {
  const { state, busy, act, devices, thisDevice } = push;
  const [removing, setRemoving] = useState<PushDevice | null>(null);
  const when = useDates("short");
  const text = note(t, state);
  const removingName = removing === null ? "" : kindName(t, removing);
  return (
    <Card data-testid="push-card">
      <CardTitle>{t.title}</CardTitle>
      <CardDescription>{devices === undefined ? t.intro : t.appIntro}</CardDescription>
      {state === "ios" && (
        <div className="grid gap-1">
          <p className="font-medium">{t.iosTitle}</p>
          <p className="text-data">{t.iosSteps}</p>
        </div>
      )}
      {text && <output className="text-data">{text}</output>}
      <Controls t={t} state={state} busy={busy} act={act} />
      {devices !== undefined && devices.length > 0 && (
        <div className="grid gap-2">
          <p className="font-medium">{t.devicesTitle}</p>
          <ul className="grid gap-1">
            {devices.map(device => (
              <DeviceRow key={device.id} t={t} when={when} device={device} mine={thisDevice?.id === device.id} busy={busy} onRemove={setRemoving} />
            ))}
          </ul>
        </div>
      )}
      <Dialog open={removing !== null} onClose={() => setRemoving(null)} labelledBy="push-remove">
        {removing && (
          <>
            <DialogTitle id="push-remove">{fill(t.removeTitle, { name: removingName })}</DialogTitle>
            <p className="text-sm">{fill(t.removeText, { name: removingName })}</p>
            <Confirm
              keep={t.removeKeep}
              onKeep={() => setRemoving(null)}
              confirm={t.remove}
              onConfirm={() => {
                act("remove", removing);
                setRemoving(null);
              }}
            />
          </>
        )}
      </Dialog>
    </Card>
  );
}
