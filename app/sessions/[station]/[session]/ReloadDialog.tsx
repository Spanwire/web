// Reloading a driven session (#245, #338): it restarts and reads its plugins, skills and MCP servers again. On a station that offers
// connectors and plugins, Reload asks first which ones, ticked as the session has them now (names the station no longer offers left out);
// unchanged ticks reload it as it is, without a selection.
import { useState } from "react";
import type { DrivenView, Selection } from "@/client/types";
import { useToast } from "@/components/shell/Toasts";
import { Button } from "@/components/ui/button";
import { ConnectorTicks, type TickWords } from "../../ConnectorTicks";
import { Dialog } from "../../SessionDialogs";
import { reloadSelection, ticksOf, type Offer, type Ticks } from "../../selection";
import type { SessionCopy } from "./copy";
import { useSessionSource } from "./session-source";

/** What a reload can choose from: the station's offer and the ticks' words; null where the station offers none, and Reload reloads at once. */
export type ReloadChoice = { offer: Offer; w: TickWords } | null;

/** The reload itself, only while the session is idle or stopped and its station online. */
function useReload(session: DrivenView, t: SessionCopy) {
  const say = useToast();
  const source = useSessionSource();
  const [busy, setBusy] = useState(false);
  const ready = session.stationOnline && session.status !== "working" && session.status !== "waiting";
  async function run(selection?: Selection) {
    setBusy(true);
    const r = await source.reload(selection);
    setBusy(false);
    say(r.ok, r.ok ? t.reloaded : `${t.failed} ${r.error}`);
  }
  return { disabled: busy || !ready, busy, run };
}

type TicksProps = {
  offer: Offer;
  ticks: Ticks;
  setTicks: (t: Ticks) => void;
  busy: boolean;
  onClose: () => void;
  onReload: () => void;
  w: TickWords;
  t: SessionCopy;
};

/** The ticks before a reload, with Cancel and Reload. */
export function ReloadTicks({ offer, ticks, setTicks, busy, onClose, onReload, w, t }: TicksProps) {
  return (
    <>
      <h2 id="reload-session-h" className="text-lg font-semibold">
        {t.reloadTitle}
      </h2>
      <ConnectorTicks offer={offer} ticks={ticks} setTicks={setTicks} t={w} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          {t.reloadCancel}
        </Button>
        <Button type="button" disabled={busy} onClick={onReload}>
          {t.reload}
        </Button>
      </div>
    </>
  );
}

/**
 * Reload for the session's ⋯ menu: its menu item, and on a station with an offer the dialog it opens. The dialog starts from the session's
 * selection each time it opens.
 */
export function useReloadAction(session: DrivenView, choice: ReloadChoice, t: SessionCopy) {
  const reloading = useReload(session, t);
  const [ticks, setTicks] = useState<Ticks | null>(null);
  const offer = choice?.offer;
  const close = () => setTicks(null);
  async function reload() {
    if (offer && ticks) {
      await reloading.run(reloadSelection(offer, session.selection, ticks));
    }
    close();
  }
  function open() {
    if (offer) {
      setTicks(ticksOf(offer, session.selection));
    } else {
      reloading.run();
    }
  }
  const action = { label: offer ? t.reloadChoose : t.reload, disabled: reloading.disabled, onSelect: open };
  const dialog = choice && (
    <Dialog open={ticks !== null} onClose={close} labelledBy="reload-session-h">
      {ticks && (
        <ReloadTicks offer={choice.offer} ticks={ticks} setTicks={setTicks} busy={reloading.busy} onClose={close} onReload={reload} w={choice.w} t={t} />
      )}
    </Dialog>
  );
  return { action, dialog };
}
