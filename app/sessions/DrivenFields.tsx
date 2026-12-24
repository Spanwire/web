// The choices of a driven start, shared by the Start session form and a start over this Mac's door: driven or in the background, the
// permission mode, the folder and Remote Control (#222, #364); through the hub they follow the agent chosen (#443): its modes, its model,
// and Remote Control only where it takes it.
import { useId } from "react";
import type { CodingAgent, Selection, StationView } from "@/client/types";
import { fill } from "@/components/fill";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { CLAUDE_CODE, modeOf, runsUnasked } from "./coding-agents";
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
/**
 * What the driven fields take: the choices, the station they run on, on a door that names agents `reachable`, and through the hub the agent
 * chosen (#443; none on a door).
 */
export type DriveProps = { drive: Drive; setDrive: (d: Drive) => void; host: DriveHost; t: SessionsCopy; reachable?: boolean; agent?: CodingAgent | null };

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

/** The modes to choose from: the agent's as its station reports them, else the form's own list (with bypass where the station allows it). */
function modesOf(host: DriveHost, agent: CodingAgent | null | undefined): { id: string; name: string }[] {
  if (agent?.modes.length) {
    return agent.modes;
  }
  const ids = host?.allowBypass ? [...MODES, "bypassPermissions"] : MODES;
  return ids.map(id => ({ id, name: id }));
}

/** The mode a driven session starts in; left at the agent's (or station's) default unless chosen. */
function ModeField({ drive, setDrive, host, t, agent, warning }: DriveProps & { warning?: string }) {
  const modes = modesOf(host, agent);
  const defaultMode = agent?.defaultMode ?? host?.defaultMode ?? "auto";
  const defaultName = modes.find(m => m.id === defaultMode)?.name ?? defaultMode;
  return (
    <label className="grid gap-1.5">
      <span className="text-[0.8125rem] font-medium">{t.permissionMode}</span>
      <NativeSelect value={drive.mode} disabled={!drive.driven} aria-describedby={warning} onChange={e => setDrive({ ...drive, mode: e.target.value })}>
        <NativeSelectOption value="">{fill(t.stationDefaultMode, { mode: defaultName })}</NativeSelectOption>
        {modes.map(m => (
          <NativeSelectOption key={m.id} value={m.id}>
            {m.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  );
}

/** The model the station runs the agent with, shown and not chosen: it is the station's setting (V13). */
export function ModelField({ model, t }: { model: string; t: SessionsCopy }) {
  const hint = useId();
  return (
    <label className="grid gap-1.5">
      <span className="text-[0.8125rem] font-medium">{t.modelLabel}</span>
      <Input readOnly value={model} aria-describedby={hint} title={t.modelOnStation} className="text-muted-foreground" />
      <span id={hint} className="sr-only">
        {t.modelOnStation}
      </span>
    </label>
  );
}

/** What Qwen Code's Auto mode lets it do without asking, beside the mode while it is chosen (#443). */
export function UnaskedWarning({ id, t }: { id: string; t: SessionsCopy }) {
  return (
    <p id={id} className="rounded-md border border-warning bg-warning-soft px-3 py-2 text-sm md:col-span-4" data-testid="unasked-warning">
      {t.unaskedWarning}
    </p>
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
export function DrivenFields({ drive, setDrive, host, t, reachable = false, agent }: DriveProps) {
  const warningId = useId();
  const warns = drive.driven && runsUnasked(agent?.id, modeOf(drive, agent, host?.defaultMode));
  return (
    <fieldset className="contents">
      <legend className="sr-only">{t.driveLegend}</legend>
      {(!agent || agent.id === CLAUDE_CODE) && <RunField drive={drive} setDrive={setDrive} t={t} />}
      <ModeField drive={drive} setDrive={setDrive} host={host} t={t} agent={agent} warning={warns ? warningId : undefined} />
      <FolderField drive={drive} setDrive={setDrive} host={host} t={t} />
      {agent?.model && <ModelField model={agent.model} t={t} />}
      {agent?.remoteControl !== false && (
        <label className="flex items-center gap-2 text-sm md:pb-2">
          <input
            type="checkbox"
            checked={remoteControlOf(drive, host)}
            disabled={!drive.driven}
            onChange={e => setDrive({ ...drive, remoteControl: e.target.checked })}
          />
          {t.remoteControl}
        </label>
      )}
      {reachable && <ReachableField drive={drive} setDrive={setDrive} t={t} />}
      {warns && <UnaskedWarning id={warningId} t={t} />}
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
