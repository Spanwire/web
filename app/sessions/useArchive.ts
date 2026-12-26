// Archiving stopped sessions (#337, Spanwire ADR 0085): a row's Archive and Back to Stopped, and Archive selected. An archived session
// leaves the lists but stays on its station, so writing to it or resuming it brings it back; Remove is for getting rid of one for good.
import { useRouter } from "@/client/navigation";
import { useState } from "react";
import type { SessionView, StationView } from "@/client/types";
import { fill } from "@/components/fill";
import { ACTION_ICONS } from "@/components/icons";
import type { RowAction } from "@/components/RowMenu";
import { useToast } from "@/components/shell/Toasts";
import { archive } from "./actions";
import type { SessionsCopy } from "./copy";

/** One archive call's answer, as the actions give it. */
type Answer = { ok: true } | { ok: false; error: string };

/** The line for the ones archived: by name for the one asked for, by count for more, none for none; the clean-up note when the stations clean up. */
function archivedLine(sessions: SessionView[], archived: number, t: SessionsCopy, cleansUp = false): string {
  if (!archived) {
    return "";
  }
  const line = sessions.length === 1 ? fill(t.archivedOne, { name: sessions[0]!.name }) : fill(t.archivedMany, { n: archived });
  return cleansUp ? `${line} ${t.archivedCleared}` : line;
}

/** Archives the sessions one by one with `archiveOne`; what the person is told, ok only when every one was archived. */
export async function archiveEach(
  sessions: SessionView[],
  archiveOne: (x: SessionView) => Promise<Answer>,
  t: SessionsCopy,
  cleansUp = false,
): Promise<{ ok: boolean; text: string }> {
  const failures: string[] = [];
  let archived = 0;
  for (const x of sessions) {
    const r = await archiveOne(x);
    if (r.ok) {
      archived++;
    } else {
      failures.push(fill(t.stopFailedFor, { name: x.name, error: r.error }));
    }
  }
  const lines = [archivedLine(sessions, archived, t, cleansUp)];
  if (failures.length) {
    lines.push(`${t.failed} ${failures.join("; ")}`);
  }
  return { ok: !failures.length, text: lines.filter(Boolean).join(" ") };
}

/** Archives the selected stopped sessions of online stations, then clears the selection and says how it went; where the stations clean up, the note says the working copies go too (#68). */
export async function archiveMany(
  sessions: SessionView[],
  t: SessionsCopy,
  done: () => void,
  say: (ok: boolean, text: string) => void,
  stations: StationView[] = [],
) {
  const cleansUp = sessions.some(x => stations.find(s => s.id === x.stationId)?.host?.workingCopies === "clean");
  const note = await archiveEach(sessions, x => archive({ stationId: x.stationId, sessionId: x.sessionId }), t, cleansUp);
  done();
  say(note.ok, note.text);
}

/** What the person is told after a row's Archive or Back to Stopped: that it was done, by name, else the refusal. */
export function archiveNote(r: Answer, x: SessionView, back: boolean, t: SessionsCopy, cleansUp = false): string {
  if (!r.ok) {
    return r.error;
  }
  const line = fill(back ? t.unarchived : t.archivedOne, { name: x.name });
  return cleansUp && !back ? `${line} ${t.archivedCleared}` : line;
}

/** Archive (a stopped session) or Back to Stopped (an archived one), an action of the row's ⋯ menu; none for a running session. */
export function useArchive(x: SessionView, t: SessionsCopy, cleansUp = false): RowAction | false {
  const say = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const back = x.archived;
  async function run() {
    setBusy(true);
    const r = await archive({ stationId: x.stationId, sessionId: x.sessionId, back });
    setBusy(false);
    say(r.ok, archiveNote(r, x, back, t, cleansUp));
    router.refresh();
  }
  if (!x.stopped && !back) {
    return false;
  }
  if (back) {
    return { label: t.unarchive, icon: ACTION_ICONS.unarchive, disabled: busy, onSelect: run };
  }
  return { label: t.archive, icon: ACTION_ICONS.archive, disabled: busy, onSelect: run };
}
