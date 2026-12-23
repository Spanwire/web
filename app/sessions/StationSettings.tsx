// A station's settings (#222): whoever directs it turns slash commands and bypassPermissions on or off, picks the mode new driven sessions
// start in and the folders they may start in, after how many idle minutes a driven session is stopped (station#64; only where the
// station reports it), and whether new driven sessions start on claude.ai (Remote Control, #293). What the machine turned off in its own configuration is shown off and can't be turned on.
import { useState, type FormEvent } from "react";
import type { StationView } from "@/client/types";
import { fill } from "@/components/fill";
import { DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { configure } from "./actions";
import type { SessionsCopy } from "./copy";
import { Dialog, FormButtons, type Say } from "./SessionDialogs";

type Host = NonNullable<StationView["host"]>;
type Settings = {
  allowSlashCommands: boolean;
  allowBypass: boolean;
  defaultMode: string;
  roots: string;
  stopIdleAfterMinutes?: string;
  defaultRemoteControl: boolean;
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
        <span id={`${id}-off`} className="pl-6 text-xs text-muted-foreground">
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

/** The folders sessions may start in, one per line, with the machine's roots they must lie under. */
function RootsField({ s, set, host, t }: { s: Settings; set: (s: Settings) => void; host: Host; t: SessionsCopy }) {
  return (
    <label className="grid gap-1.5">
      <span className={FIELD}>{t.rootsLabel}</span>
      <Textarea name="roots" rows={3} value={s.roots} aria-describedby="roots-hint" onChange={e => set({ ...s, roots: e.target.value })} />
      <span id="roots-hint" className="font-mono text-xs text-muted-foreground">
        {fill(t.rootsHint, { roots: host.limits.roots.join(", ") })}
      </span>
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
      <span id="idle-hint" className="text-xs text-muted-foreground">
        {t.stopIdleHint}
      </span>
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
  const roots = s.roots
    .split("\n")
    .map(r => r.trim())
    .filter(Boolean);
  const { stopIdleAfterMinutes, ...rest } = s;
  const idle = stopIdleAfterMinutes === undefined ? {} : { stopIdleAfterMinutes: Number(stopIdleAfterMinutes) };
  const r = await configure({ stationId: station.id, ...rest, roots, ...idle });
  if (!r.ok) {
    return r.error;
  }
  say(true, fill(t.settingsSaved, { name: r.value.station }));
  return null;
}

type FormProps = { station: StationView; host: Host; onClose: () => void; say: Say; t: SessionsCopy };

/** The settings form of one station, as it reports them now. */
function SettingsForm({ station, host, onClose, say, t }: FormProps) {
  const [s, set] = useState<Settings>({
    allowSlashCommands: host.allowSlashCommands,
    allowBypass: host.allowBypass,
    defaultMode: host.defaultMode,
    roots: host.roots.join("\n"),
    stopIdleAfterMinutes: host.stopIdleAfterMinutes === undefined ? undefined : String(host.stopIdleAfterMinutes),
    defaultRemoteControl: host.defaultRemoteControl,
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    const failed = await save(station, s, say, t);
    setPending(false);
    setError(failed);
    if (!failed) {
      onClose();
    }
  }
  return (
    <form className="grid gap-4" onSubmit={submit} aria-label={fill(t.settingsAria, { name: station.name })}>
      <p className="text-sm text-muted-foreground">{t.settingsBody}</p>
      <Switches s={s} set={set} host={host} t={t} />
      <ModeField s={s} set={set} t={t} />
      <RootsField s={s} set={set} host={host} t={t} />
      <IdleField s={s} set={set} t={t} />
      {error && (
        <p role="alert" className="text-destructive">
          {t.failed} {error}
        </p>
      )}
      <FormButtons cancel={t.cancel} onCancel={onClose} submit={t.settingsSave} pending={pending} />
    </form>
  );
}

type Props = { configuring: StationView | null; setConfiguring: (s: StationView | null) => void; say: Say; t: SessionsCopy };

/** The dialog with a station's settings while `configuring` names one. */
export function SettingsDialog({ configuring, setConfiguring, say, t }: Props) {
  const host = configuring?.host;
  return (
    <Dialog open={configuring !== null} onClose={() => setConfiguring(null)} labelledBy="settings-h">
      {configuring && host && (
        <>
          <DialogTitle id="settings-h">{fill(t.settingsTitle, { name: configuring.name })}</DialogTitle>
          <SettingsForm key={configuring.id} station={configuring} host={host} onClose={() => setConfiguring(null)} say={say} t={t} />
        </>
      )}
    </Dialog>
  );
}
