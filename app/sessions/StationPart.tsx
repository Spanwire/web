// The Station settings part of a station's settings (#301): how the station is set up on its machine. Its name, which only Spanwire uses and
// which changes at once, the machine it stands on (#484), and what its install command carries (default folder, Claude command, Claude
// configuration folder), which take effect after reinstalling it; with the way to a new install command, and a note while it runs with
// another default folder. Also the pieces both parts of the dialog share.
import { useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import type { SessionsList, StationView } from "@/client/types";
import { fill } from "@/components/fill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { edit } from "./actions";
import { InstallFields } from "./AddStation";
import type { SessionsCopy } from "./copy";
import { waitsForReinstall } from "./folders";
import type { Say } from "./SessionDialogs";

/** A field's name. */
const FIELD = "text-[0.8125rem] font-medium";
/** A hint under a field. */
export const HINT = "text-xs text-muted-foreground";
/** One part of the dialog, set off from the one above. */
export const PART = "grid gap-4 border-t border-border pt-4 first:border-t-0 first:pt-0";

/** A part's error, when its save failed. */
export function Failed({ error, t }: { error: string | null; t: SessionsCopy }) {
  if (!error) {
    return null;
  }
  return (
    <p role="alert" className="text-destructive">
      {t.failed} {error}
    </p>
  );
}

/** A part's Save, off while it is sent, with what saving does beside it. */
export function SaveRow({ label, pending, note }: { label: string; pending: boolean; note?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
      {note && <span className={`mr-auto ${HINT}`}>{note}</span>}
      <Button type="submit" disabled={pending}>
        {label}
      </Button>
    </div>
  );
}

/** Runs a part's save: off while it is sent, its error shown until the next. */
export function useSave(run: (form: HTMLFormElement) => Promise<string | null>) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(await run(e.currentTarget));
    setPending(false);
  }
  return { error, pending, submit };
}

type StationPartProps = {
  station: StationView;
  /** The person's stations, whose machines the Machine field offers to pick from. */
  stations: StationView[];
  setData: Dispatch<SetStateAction<SessionsList>>;
  onReissue: (s: StationView) => void;
  say: Say;
  t: SessionsCopy;
};

/** Saves the station settings: the page shows the new name and install fields at once and says so, or the error comes back. */
async function saveStation({ station, setData, say, t }: StationPartProps, form: FormData): Promise<string | null> {
  const text = (key: string) => String(form.get(key) ?? "");
  const machine = text("machine").trim();
  const r = await edit({
    stationId: station.id,
    name: text("name"),
    machine: machine || null,
    startDir: text("startDir"),
    claudeCommand: text("claudeCommand"),
    claudeConfigDir: text("claudeConfigDir"),
  });
  if (!r.ok) {
    return r.error;
  }
  const { name, install, machine: applied } = r.value;
  setData(d => ({
    stations: d.stations.map(s => (s.id === station.id ? { ...s, name, install, machine: applied } : s)),
    sessions: d.sessions.map(x => (x.stationId === station.id ? { ...x, station: name } : x)),
  }));
  say(true, name === station.name ? fill(t.edited, { name }) : fill(t.renamed, { was: station.name, name }));
  return null;
}

/** The machines of the person's other stations, each once, in order: what the Machine field offers to pick from (#484). */
function machineChoices(stations: StationView[], station: StationView): string[] {
  const machines = new Set<string>();
  for (const s of stations) {
    if (s.id !== station.id && s.machine) {
      machines.add(s.machine);
    }
  }
  return [...machines].sort();
}

/** The station's name, its machine and install fields, with a note while it runs with another default folder than they give. */
function StationFields({ station, stations, t }: { station: StationView; stations: StationView[]; t: SessionsCopy }) {
  const running = station.host?.startDir;
  const machines = machineChoices(stations, station);
  return (
    <>
      <label className="grid gap-1.5">
        <span className={FIELD}>{t.editName}</span>
        <Input name="name" required maxLength={64} defaultValue={station.name} />
      </label>
      <label className="grid gap-1.5">
        <span className={FIELD}>
          {t.machine} <span className="font-normal text-muted-foreground">{t.optional}</span>
        </span>
        <Input name="machine" maxLength={60} defaultValue={station.machine ?? ""} list={machines.length ? "machine-choices" : undefined} />
        <datalist id="machine-choices">
          {machines.map(machine => (
            <option key={machine} value={machine} />
          ))}
        </datalist>
        <span className={HINT}>{t.machineHint}</span>
      </label>
      <InstallFields t={t} install={station.install} />
      {waitsForReinstall(station.install.startDir, running) && (
        <p data-testid="runs-with" className="text-xs text-warning">
          {fill(t.runsWith, { folder: running ?? "" })}
        </p>
      )}
    </>
  );
}

/** The Station settings part: its name and its install fields, saved for the next install command, and the way to that command. */
export function StationPart(p: StationPartProps) {
  const { station, onReissue, t } = p;
  const { error, pending, submit } = useSave(form => saveStation(p, new FormData(form)));
  return (
    <section className={PART} aria-labelledby="station-settings-h">
      <h3 id="station-settings-h" className="text-[0.9375rem] font-semibold">
        {t.stationSettings}
      </h3>
      <p className="text-sm text-muted-foreground">{t.stationSettingsBody}</p>
      <form className="grid gap-4" onSubmit={submit} aria-labelledby="station-settings-h">
        <StationFields station={station} stations={p.stations} t={t} />
        <Failed error={error} t={t} />
        <SaveRow label={t.stationSettingsSave} pending={pending} note={t.stationSettingsReinstall} />
      </form>
      <div>
        <Button type="button" variant="secondary" size="sm" onClick={() => onReissue(station)}>
          {t.newInstallCommand}
        </Button>
      </div>
    </section>
  );
}
