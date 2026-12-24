// The choices of a driven start, shared by the Start session form and a start over this Mac's door: driven or in the background, the
// permission mode, the folder and Remote Control (#222, #364).
import type { Selection, StationView } from "@/client/types";
import { fill } from "@/components/fill";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { SessionsCopy } from "./copy";
import { FolderField } from "./FolderField";
import { ReachableField } from "./ReachableField";

/** How a session on a station that drives sessions starts: driven or in the background, its mode, folder, Remote Control and connectors. */
export type Drive = {
  driven: boolean;
  mode: string;
  folder: string;
  /** Remote Control (claude.ai); null until the person changes it: the station's default then (#293). */
  remoteControl: boolean | null;
  reachableAs?: string;
  /** The connectors and plugins of a driven start through the hub (ADR 0071); left out, everything the station offers. */
  selection?: Selection;
};
const MODES = ["auto", "default", "acceptEdits", "plan"];

/** What the driven fields need of the station: whether it allows bypassing permissions, its default mode, and where it has them its default
 * and allowed folders (#301) and whether new sessions start on claude.ai (#293; a door doesn't say). */
export type DriveHost =
  | (Pick<NonNullable<StationView["host"]>, "allowBypass" | "defaultMode"> & { startDir?: string; roots?: string[]; defaultRemoteControl?: boolean })
  | null
  | undefined;
/** What the driven fields take: the choices, the station they run on, and on a door that names agents, `reachable`. */
export type DriveProps = { drive: Drive; setDrive: (d: Drive) => void; host: DriveHost; t: SessionsCopy; reachable?: boolean };

/** Driven or in the background. */
function RunField({ drive, setDrive, t }: Pick<DriveProps, "drive" | "setDrive" | "t">) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[0.8125rem] font-medium">{t.runAs}</span>
      <NativeSelect value={drive.driven ? "driven" : "background"} onChange={e => setDrive({ ...drive, driven: e.target.value === "driven" })}>
        <NativeSelectOption value="driven">{t.runDriven}</NativeSelectOption>
        <NativeSelectOption value="background">{t.runBackground}</NativeSelectOption>
      </NativeSelect>
    </label>
  );
}

/** The mode a driven session starts in; left at the station's default unless chosen. */
function ModeField({ drive, setDrive, host, t }: DriveProps) {
  const modes = host?.allowBypass ? [...MODES, "bypassPermissions"] : MODES;
  const defaultMode = host?.defaultMode ?? "auto";
  return (
    <label className="grid gap-1.5">
      <span className="text-[0.8125rem] font-medium">{t.permissionMode}</span>
      <NativeSelect value={drive.mode} disabled={!drive.driven} onChange={e => setDrive({ ...drive, mode: e.target.value })}>
        <NativeSelectOption value="">{fill(t.stationDefaultMode, { mode: defaultMode })}</NativeSelectOption>
        {modes.map(m => (
          <NativeSelectOption key={m} value={m}>
            {m}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  );
}

/** Whether the Remote Control box is ticked: as the person set it, else as the station's default (#293), else off. */
export function remoteControlOf(drive: Drive, host: DriveHost): boolean {
  return drive.remoteControl ?? host?.defaultRemoteControl ?? false;
}

/**
 * The choices of a driven start; shown only for a station that drives sessions. Its fields take their places in the form's grid. On a
 * presence station whose door names agents (`reachable`), the agent it works as.
 */
export function DrivenFields({ drive, setDrive, host, t, reachable = false }: DriveProps) {
  return (
    <fieldset className="contents">
      <legend className="sr-only">{t.driveLegend}</legend>
      <RunField drive={drive} setDrive={setDrive} t={t} />
      <ModeField drive={drive} setDrive={setDrive} host={host} t={t} />
      <FolderField drive={drive} setDrive={setDrive} host={host} t={t} />
      <label className="flex items-center gap-2 text-sm md:pb-2">
        <input
          type="checkbox"
          checked={remoteControlOf(drive, host)}
          disabled={!drive.driven}
          onChange={e => setDrive({ ...drive, remoteControl: e.target.checked })}
        />
        {t.remoteControl}
      </label>
      {reachable && <ReachableField drive={drive} setDrive={setDrive} t={t} />}
    </fieldset>
  );
}

/** What the start action gets of the driven choices: nothing for a station that doesn't drive, no mode for a background start. */
export function drivenArgs(drive: Drive | null) {
  if (!drive) {
    return {};
  }
  if (!drive.driven) {
    return { driven: false, folder: drive.folder };
  }
  // No mode or Remote Control chosen: the station's defaults (its settings).
  const { mode, remoteControl, ...rest } = drive;
  return { ...rest, ...(mode && { mode }), ...(remoteControl !== null && { remoteControl }) };
}
