// A station's settings (#222, #301), in one dialog of two parts. Session settings: how sessions on it run (slash commands, bypassPermissions,
// the mode new driven sessions start in, the allowed folders, after how many idle minutes a driven session is stopped where the station
// reports it, whether new driven sessions start on claude.ai too, #293, and what becomes of a session's working copies once it is
// finished, #68), sent to the running station and live at once; what the machine
// turned off in its own configuration is shown off and can't be turned on. Station settings: its name, which only Spanwire uses, and what
// its install command carries (default folder, Claude command, Claude configuration folder), which take effect after reinstalling it.
// Between them, where the hub has tasks (#453), whether Spanwire starts the person's tasks on it, and how many at once (TasksPart).
import { useState, type Dispatch, type SetStateAction } from "react";
import type { SessionsList, StationView } from "@/client/types";
import { fill } from "@/components/fill";
import { Button } from "@/components/ui/button";
import { DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { configure } from "./actions";
import type { SessionsCopy } from "./copy";
import { insideAllowed, linesOf } from "./folders";
import { Failed, HINT, PART, SaveRow, StationPart, useSave } from "./StationPart";
import { Dialog, type Say } from "./SessionDialogs";
import { TasksPart } from "./TasksPart";
import { useHasTasks } from "@/components/shell/has-tasks";

type Host = NonNullable<StationView["host"]>;
type Settings = {
  allowSlashCommands: boolean;
  allowBypass: boolean;
  defaultMode: string;
  roots: string;
  stopIdleAfterMinutes?: string;
  defaultRemoteControl: boolean;
  workingCopies?: "keep" | "clean";
};
const MODES = ["auto", "default", "acceptEdits", "plan"];
const FIELD = "text-[0.8125rem] font-medium";

type SwitchProps = { id: string; label: string; checked: boolean; allowed: boolean; onChange: (on: boolean) => void; t: SessionsCopy };

/** One on/off setting; off and disabled where the machine turned it off, with why. */
function Switch({ id, label, checked, allowed, onChange, t }: SwitchProps) {
  return (
    <div className="grid gap-0.5">
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name={id}
          checked={checked && allowed}
          disabled={!allowed}
          aria-describedby={allowed ? undefined : `${id}-off`}
          onChange={e => onChange(e.target.checked)}
        />
        {label}
      </label>
      {!allowed && (
        <span id={`${id}-off`} className={`pl-6 ${HINT}`}>
          {t.offOnMachine}
        </span>
      )}
    </div>
  );
}

/** The mode new sessions start in: bypassPermissions only while bypass is on. */
function ModeField({ s, set, t }: { s: Settings; set: (s: Settings) => void; t: SessionsCopy }) {
  const modes = s.allowBypass ? [...MODES, "bypassPermissions"] : MODES;
  return (
    <label className="grid gap-1.5">
      <span className={FIELD}>{t.defaultModeLabel}</span>
      <NativeSelect value={s.defaultMode} onChange={e => set({ ...s, defaultMode: e.target.value })}>
        {modes.map(m => (
          <NativeSelectOption key={m} value={m}>
            {m}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  );
}

/** The allowed folders, one per line, with the machine's roots they must lie under, and a warning while the default folder is outside them. */
function RootsField({ s, set, host, t }: { s: Settings; set: (s: Settings) => void; host: Host; t: SessionsCopy }) {
  const outside = !insideAllowed(host.startDir, linesOf(s.roots));
  return (
    <label className="grid gap-1.5">
      <span className={FIELD}>{t.rootsLabel}</span>
      <Textarea
        name="roots"
        rows={3}
        value={s.roots}
        aria-describedby={outside ? "roots-hint roots-default" : "roots-hint"}
        onChange={e => set({ ...s, roots: e.target.value })}
      />
      <span id="roots-hint" className={HINT}>
        {fill(t.rootsHint, { roots: host.limits.roots.join(", ") })}
      </span>
      {outside && (
        <span id="roots-default" className="text-xs text-warning">
          {fill(t.defaultOutside, { folder: host.startDir })}
        </span>
      )}
    </label>
  );
}

/** After how many idle minutes a driven session is stopped, 0 never; shown only where the station reports it. */
function IdleField({ s, set, t }: { s: Settings; set: (s: Settings) => void; t: SessionsCopy }) {
  if (s.stopIdleAfterMinutes === undefined) {
    return null;
  }
  return (
    <label className="grid gap-1.5">
      <span className={FIELD}>{t.stopIdleLabel}</span>
      <Input
        name="stopIdleAfterMinutes"
        type="number"
        inputMode="numeric"
        min={0}
        step={1}
        required
        className="w-32"
        value={s.stopIdleAfterMinutes}
        aria-describedby="idle-hint"
        onChange={e => set({ ...s, stopIdleAfterMinutes: e.target.value })}
      />
      <span id="idle-hint" className={HINT}>
        {t.stopIdleHint}
      </span>
    </label>
  );
}

/** The machine's word on working copies (#68): why there is no choice at all, or why cleaning is refused; nothing where the choice stands. */
function workingCopiesHint(limit: Host["limits"]["workingCopies"], t: SessionsCopy): string | undefined {
  if (limit === "off") {
    return t.workingCopiesOff;
  }
  return limit === "keep" ? t.workingCopiesKeepOnly : undefined;
}

/** What becomes of a session's working copies once it is finished (#68): keep or clean; shown only where the station reports it, and
 * where the machine's own configuration allows only keeping, cleaning is refused there. */
function WorkingCopiesField({ s, set, host, t }: { s: Settings; set: (s: Settings) => void; host: Host; t: SessionsCopy }) {
  if (host.workingCopies === undefined) {
    return null;
  }
  const limit = host.limits.workingCopies;
  const hint = workingCopiesHint(limit, t);
  return (
    <label className="grid gap-1.5">
      <span className={FIELD}>{t.workingCopiesLabel}</span>
      {limit !== "off" && (
        <NativeSelect
          name="workingCopies"
          value={s.workingCopies ?? "keep"}
          aria-describedby={hint ? "working-copies-hint" : undefined}
          onChange={e => set({ ...s, workingCopies: e.target.value as "keep" | "clean" })}
        >
          <NativeSelectOption value="keep">{t.workingCopiesKeep}</NativeSelectOption>
          <NativeSelectOption value="clean" disabled={limit === "keep"}>
            {t.workingCopiesClean}
          </NativeSelectOption>
        </NativeSelect>
      )}
      {hint && (
        <span id="working-copies-hint" className={HINT}>
          {hint}
        </span>
      )}
    </label>
  );
}

/** The settings with bypass on or off; turning it off takes bypassPermissions away as the default mode too. */
const withBypass = (s: Settings, on: boolean): Settings => ({
  ...s,
  allowBypass: on,
  defaultMode: !on && s.defaultMode === "bypassPermissions" ? "auto" : s.defaultMode,
});

/** The on/off settings: slash commands, bypass, and whether new sessions start on claude.ai (#293), which no machine limit holds. */
function Switches({ s, set, host, t }: { s: Settings; set: (s: Settings) => void; host: Host; t: SessionsCopy }) {
  return (
    <>
      <Switch
        id="slash"
        label={t.slashCommandsLabel}
        checked={s.allowSlashCommands}
        allowed={host.limits.allowSlashCommands}
        onChange={on => set({ ...s, allowSlashCommands: on })}
        t={t}
      />
      <Switch id="bypass" label={t.bypassLabel} checked={s.allowBypass} allowed={host.limits.allowBypass} onChange={on => set(withBypass(s, on))} t={t} />
      <Switch
        id="remote-control"
        label={t.defaultRemoteControlLabel}
        checked={s.defaultRemoteControl}
        allowed
        onChange={on => set({ ...s, defaultRemoteControl: on })}
        t={t}
      />
    </>
  );
}

/** Sends the settings; null once the station applied them, the error otherwise. */
async function save(station: StationView, s: Settings, say: Say, t: SessionsCopy): Promise<string | null> {
  const roots = linesOf(s.roots);
  const { stopIdleAfterMinutes, ...rest } = s;
  const idle = stopIdleAfterMinutes === undefined ? {} : { stopIdleAfterMinutes: Number(stopIdleAfterMinutes) };
  const r = await configure({ stationId: station.id, ...rest, roots, ...idle });
  if (!r.ok) {
    return r.error;
  }
  say(true, fill(t.settingsSaved, { name: r.value.station }));
  return null;
}

/** The session settings of a station that takes them now, as it reports them; saved, they are live at once. */
function SessionSettingsForm({ station, host, say, t }: { station: StationView; host: Host; say: Say; t: SessionsCopy }) {
  const [s, set] = useState<Settings>({
    allowSlashCommands: host.allowSlashCommands,
    allowBypass: host.allowBypass,
    defaultMode: host.defaultMode,
    roots: host.roots.join("\n"),
    stopIdleAfterMinutes: host.stopIdleAfterMinutes === undefined ? undefined : String(host.stopIdleAfterMinutes),
    defaultRemoteControl: host.defaultRemoteControl,
    workingCopies: host.workingCopies,
  });
  const { error, pending, submit } = useSave(() => save(station, s, say, t));
  return (
    <form className="grid gap-4" onSubmit={submit} aria-labelledby="session-settings-h">
      <Switches s={s} set={set} host={host} t={t} />
      <ModeField s={s} set={set} t={t} />
      <RootsField s={s} set={set} host={host} t={t} />
      <IdleField s={s} set={set} t={t} />
      <WorkingCopiesField s={s} set={set} host={host} t={t} />
      <Failed error={error} t={t} />
      <SaveRow label={t.sessionSettingsSave} pending={pending} />
    </form>
  );
}

/** Why a station's session settings can't be changed from here now: it keeps its sessions on its machine, or it is offline. */
export function sessionSettingsAbsent(station: StationView, t: SessionsCopy): string | null {
  if (station.boundary === "presence") {
    return fill(t.sessionSettingsPresence, { name: station.name });
  }
  return station.online && station.host ? null : fill(t.sessionSettingsOffline, { name: station.name });
}

/** The Session settings part: the form while the station takes them, else why not. */
export function SessionPart({ station, say, t }: { station: StationView; say: Say; t: SessionsCopy }) {
  const absent = sessionSettingsAbsent(station, t);
  return (
    <section className={PART} aria-labelledby="session-settings-h">
      <h3 id="session-settings-h" className="text-[0.9375rem] font-semibold">
        {t.sessionSettings}
      </h3>
      <p className="text-sm text-muted-foreground">{absent ?? t.sessionSettingsBody}</p>
      {!absent && station.host && <SessionSettingsForm station={station} host={station.host} say={say} t={t} />}
    </section>
  );
}

type Props = {
  configuring: StationView | null;
  setConfiguring: (s: StationView | null) => void;
  /** The person's stations, whose machines the station settings' Machine field offers to pick from (#484). */
  stations: StationView[];
  setData: Dispatch<SetStateAction<SessionsList>>;
  /** Opens the new install command's dialog in place of this one. */
  onReissue: (s: StationView) => void;
  say: Say;
  t: SessionsCopy;
  /** Opened for the setting for tasks (`?settings=tasks`), whose first choice then takes the focus. */
  focusTasks?: boolean;
};

/** The dialog with a station's settings while `configuring` names one: its session settings, then its station settings. */
export function SettingsDialog({ configuring, setConfiguring, stations, setData, onReissue, say, t, focusTasks = false }: Props) {
  const close = () => setConfiguring(null);
  const tasks = useHasTasks();
  return (
    <Dialog open={configuring !== null} onClose={close} labelledBy="settings-h" wide>
      {configuring && (
        <>
          <DialogTitle id="settings-h">{fill(t.settingsTitle, { name: configuring.name })}</DialogTitle>
          <div key={configuring.id} className="grid gap-4">
            <SessionPart station={configuring} say={say} t={t} />
            {tasks && <TasksPart station={configuring} setData={setData} say={say} t={t} focus={focusTasks} />}
            <StationPart station={configuring} stations={stations} setData={setData} onReissue={s => (close(), onReissue(s))} say={say} t={t} />
          </div>
          <div className="flex justify-end">
            <Button type="button" variant="secondary" onClick={close}>
              {t.close}
            </Button>
          </div>
        </>
      )}
    </Dialog>
  );
}
