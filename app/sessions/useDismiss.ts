// A session's Dismiss and Bring back (#240), an action of its ⋯ menu in the sessions table.
import { useRouter } from "@/client/navigation";
import { useState } from "react";
import type { SessionView } from "@/client/types";
import { fill } from "@/components/fill";
import { ACTION_ICONS } from "@/components/icons";
import type { RowAction } from "@/components/RowMenu";
import { useToast } from "@/components/shell/Toasts";
import { dismiss } from "./actions";
import type { SessionsCopy } from "./copy";

/** Dismiss (a session waiting on the person) or Bring back (one they dismissed), #240: kept per person, the session itself untouched. */
export function useDismiss(x: SessionView, t: SessionsCopy): RowAction | false {
  const say = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const back = x.dismissed;
  async function run() {
    setBusy(true);
    const r = await dismiss({ stationId: x.stationId, sessionId: x.sessionId, back });
    setBusy(false);
    const done = fill(back ? t.undismissed : t.dismissed, { name: x.name });
    say(r.ok, r.ok ? done : r.error);
    router.refresh();
  }
  if (x.state !== "needs_you" && !x.dismissed) {
    return false;
  }
  if (back) {
    return { label: t.undismiss, icon: ACTION_ICONS.undismiss, disabled: busy, onSelect: run };
  }
  return { label: t.dismiss, icon: ACTION_ICONS.dismiss, disabled: busy, onSelect: run };
}
