// The Tasks part of a station's settings (#453, Spanwire ADR 0091): whether Spanwire starts the person's tasks here (On; Only when no
// other station is available; Off) and how many at once, with the station's agents and their room for another task (#490) above the
// choices. The hub keeps it; the station never sees it, so it applies at once, online or not.
import { useState, type Dispatch, type SetStateAction } from "react";
import type { SessionsList, StationView } from "@/client/types";
import { fill } from "@/components/fill";
import { Input } from "@/components/ui/input";
import { saveTaskSetting } from "../tasks/actions";
import { roomLine } from "../tasks/board";
import { Failed, HINT, PART, SaveRow, useSave } from "./StationPart";
import type { SessionsCopy } from "./copy";
import type { Say } from "./SessionDialogs";

type Mode = "on" | "last" | "off";
const MODES: Mode[] = ["on", "last", "off"];

type Props = {
  station: StationView;
  setData: Dispatch<SetStateAction<SessionsList>>;
  say: Say;
  t: SessionsCopy;
  /** Whether the dialog was opened for this part (`?settings=tasks`): its first choice takes the focus. */
  focus?: boolean;
};

/** The setting as the station has it. */
export const taskSettingOf = (station: StationView): Setting => ({
  tasks: station.tasks,
  tasksAtOnce: station.tasksAtOnce,
  wakeForTasks: station.wake?.forTasks ?? false,
});

type Setting = { tasks: Mode; tasksAtOnce: number | null; wakeForTasks: boolean };
type FieldsProps = { s: Setting; set: (s: Setting) => void; w: SessionsCopy["taskSetting"]; focus: boolean };

/** On, only when no other station is available, or off. */
function ModeChoices({ s, set, w, focus }: FieldsProps) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-[0.8125rem] font-medium">{w.label}</legend>
      {MODES.map((m, i) => (
        <label key={m} className="flex items-center gap-2 text-sm">
          <input type="radio" name="tasks" value={m} checked={s.tasks === m} autoFocus={focus && i === 0} onChange={() => set({ ...s, tasks: m })} />
          {w[m]}
        </label>
      ))}
    </fieldset>
  );
}

/** How many tasks at once, 1 to 20, or empty for as many as fit (automatic); off while tasks are. */
function AtOnce({ s, set, w }: FieldsProps) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[0.8125rem] font-medium">{w.atOnce}</span>
      <Input
        name="tasksAtOnce"
        type="number"
        inputMode="numeric"
        min={1}
        max={20}
        step={1}
        className="w-36"
        value={s.tasksAtOnce ?? ""}
        placeholder={w.automatic}
        disabled={s.tasks === "off"}
        aria-describedby="tasks-at-once-hint"
        onChange={e => set({ ...s, tasksAtOnce: e.target.value === "" ? null : Number(e.target.value) })}
      />
      <span id="tasks-at-once-hint" className={HINT}>
        {w.atOnceHint}
      </span>
    </label>
  );
}

/** Whether a waiting task may wake this machine (#61, Spanwire/spanwire#322): off unless the person says so. */
function WakeForTasks({ s, set, w }: FieldsProps) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="flex items-center gap-2">
        <input type="checkbox" checked={s.wakeForTasks} onChange={e => set({ ...s, wakeForTasks: e.target.checked })} />
        {w.wakeForTasks}
      </span>
      <span className={HINT}>{w.wakeForTasksHint}</span>
    </label>
  );
}

/** The Tasks part: three choices and the number at once, saved together; the page shows the new setting at once. */
export function TasksPart({ station, setData, say, t, focus = false }: Props) {
  const w = t.taskSetting;
  const [s, set] = useState(() => taskSettingOf(station));
  const { error, pending, submit } = useSave(async () => {
    const r = await saveTaskSetting(station.id, s.tasks, s.tasksAtOnce, s.wakeForTasks);
    if (!r.ok) {
      return r.error;
    }
    const { tasks, tasksAtOnce, wakeForTasks } = r.value;
    setData(d => ({
      ...d,
      stations: d.stations.map(x => (x.id === station.id ? { ...x, tasks, tasksAtOnce, wake: { ...x.wake, forTasks: wakeForTasks } } : x)),
    }));
    say(true, fill(w.saved, { name: station.name }));
    return null;
  });
  const lines = station.tasks === "off" ? [] : (station.host?.agents ?? []).map(a => roomLine(a, w)).filter((l): l is string => l !== null);
  return (
    <section className={PART} aria-labelledby="tasks-settings-h" data-testid="tasks-setting">
      <h3 id="tasks-settings-h" className="text-[0.9375rem] font-semibold">
        {w.title}
      </h3>
      <p className="text-sm text-muted-foreground">{w.body}</p>
      {lines.length > 0 && (
        <ul className="grid gap-1 text-sm">
          {lines.map(l => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
      <form className="grid gap-4" onSubmit={submit} aria-labelledby="tasks-settings-h">
        <ModeChoices s={s} set={set} w={w} focus={focus} />
        <AtOnce s={s} set={set} w={w} focus={false} />
        <WakeForTasks s={s} set={set} w={w} focus={false} />
        <Failed error={error} t={t} />
        <SaveRow label={w.save} pending={pending} />
      </form>
    </section>
  );
}
