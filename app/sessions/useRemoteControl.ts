// A driven session's "On claude.ai (Remote Control)" (#293), an on/off item of its ⋯ menu, in the sessions table and on its page: the
// station switches it without a restart and keeps it. Through the ACP adapter it waits for an idle session, so it is off while one works.
import { useState } from "react";
import { useRouter } from "@/client/navigation";
import { fill } from "@/components/fill";
import type { RowAction } from "@/components/RowMenu";
import { useToast } from "@/components/shell/Toasts";
import { setRemoteControl, type Done } from "./actions";

/** How the item switches it: through the hub by default; a session's source may have none (one over this machine's door). */
export type Switch = (remoteControl: boolean) => Promise<Done<{ remoteControl: boolean }>>;

/** What the item needs of a session, as the table's rows and the session page have it. */
export type Switchable = {
  stationId: string;
  sessionId: string;
  name: string;
  kind: string;
  stationOnline: boolean;
  status: string;
  runner?: string | null;
  remoteControl: boolean;
};

/** The item's words: its label, and the toasts once it switched or failed. */
export type RemoteControlWords = { remoteControlItem: string; remoteControlOn: string; remoteControlOff: string; failed: string };

/** Whether the session can be switched now: a driven one on a station online, and not mid-turn where the switch is a prompt (ACP). */
export function switchable(x: Switchable): boolean {
  const busy = x.status === "working" || x.status === "waiting";
  return x.kind === "driven" && x.stationOnline && !(busy && x.runner !== "stream-json");
}

/** What the toast says once the switch answered: the state the station holds now, or why it failed. */
export function switchedText(r: Done<{ remoteControl: boolean }>, name: string, t: RemoteControlWords): string {
  if (!r.ok) {
    return `${t.failed} ${r.error}`;
  }
  return fill(r.value.remoteControl ? t.remoteControlOn : t.remoteControlOff, { name });
}

/** The ⋯ menu's Remote Control item for a driven session; nothing for any other, or where `via` is null. */
export function useRemoteControl(x: Switchable, t: RemoteControlWords, via?: Switch | null): RowAction | false {
  const say = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const on = x.remoteControl;
  async function run() {
    setBusy(true);
    const r = await (via ?? (remoteControl => setRemoteControl({ stationId: x.stationId, sessionId: x.sessionId, remoteControl })))(!on);
    setBusy(false);
    say(r.ok, switchedText(r, x.name, t));
    router.refresh();
  }
  if (x.kind !== "driven" || via === null) {
    return false;
  }
  return { label: t.remoteControlItem, checked: on, disabled: busy || !switchable(x), onSelect: run };
}
