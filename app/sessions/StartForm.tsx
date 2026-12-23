// The Sessions page's form that starts a session: on which station, as which agent, how it runs, with which first request; Start last.
// In Spanwire's app this machine's stations are in its list too (#364): one whose sessions don't go to the hub starts over its door, without
// an agent or workspaces, which only the hub gives a session (#320, ADR 0065).
import { useState, type FormEvent } from "react";
import type { StationView, WorkspaceChoices } from "@/client/types";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { start as actStart } from "./actions";
import type { LocalStation } from "@/client/local";
import { FIRST_LOCAL_DRIVE, namesAgents, placesOf, useChosenStation, useDoorStart, type Place } from "./start-places";
import type { SessionsCopy } from "./copy";
import type { Say } from "./SessionDialogs";
import { CARD } from "./session-text";
import { ReachableField } from "./ReachableField";
import { WorkspaceTicks } from "./Workspaces";
import { workspacesWords } from "./workspaces-words";

/** One of the person's agents, with the ids of the workspaces it is in. */
export type StartAgent = { id: string; name: string; workspaces: string[] };
type Agent = StartAgent;

/** The station to start on. */
function StationField({ places, chosen, setStation, t }: { places: Place[]; chosen: string; setStation: (id: string) => void; t: SessionsCopy }) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[0.8125rem] font-medium">{t.station}</span>
      <NativeSelect value={chosen} onChange={e => setStation(e.target.value)} required>
        {places.map(p => (
          <NativeSelectOption key={p.value} value={p.value} disabled={!p.enabled}>
            {p.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  );
}

/** The first request, sent to the new session as it starts. */
export function PromptField({ prompt, setPrompt, maxText, t }: { prompt: string; setPrompt: (p: string) => void; maxText: number; t: SessionsCopy }) {
  return (
    <label className="grid gap-1.5 md:col-span-4">
      <span className="text-[0.8125rem] font-medium">
        {t.firstRequest} <span className="font-normal text-muted-foreground">{t.optional}</span>
      </span>
      <Textarea
        rows={3}
        className="min-h-[4.5rem] resize-y py-1.5"
        placeholder={t.firstRequestPlaceholder}
        value={prompt}
        maxLength={maxText}
        onChange={e => setPrompt(e.target.value)}
      />
    </label>
  );
}

/** The agent the new session works as: a new one, or one of the person's; on a station too old for that, a note to update it. */
function AgentField({
  agents,
  agent,
  setAgent,
  connects,
  t,
}: {
  agents: Agent[];
  agent: string;
  setAgent: (a: string) => void;
  connects: boolean;
  t: SessionsCopy;
}) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[0.8125rem] font-medium">{t.asAgent}</span>
      <NativeSelect value={agent} onChange={e => setAgent(e.target.value)} aria-describedby="agent-hint" title={t.agentHint}>
        <NativeSelectOption value="">{t.noAgent}</NativeSelectOption>
        {agents.map(a => (
          <NativeSelectOption key={a.id} value={a.id}>
            {a.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {connects && (
        <span id="agent-hint" className="sr-only">
          {t.agentHint}
        </span>
      )}
      {!connects && (
        <span id="agent-hint" className="text-xs text-muted-foreground">
          {t.agentOldStation}
        </span>
      )}
    </label>
  );
}

/** How a session on a station that drives sessions starts: driven or in the background, its mode, folder and Remote Control (null: the station's default, #293). */
export type Drive = { driven: boolean; mode: string; folder: string; remoteControl: boolean | null; reachableAs?: string };
const MODES = ["auto", "default", "acceptEdits", "plan"];

/** What the driven fields need of the station: whether it allows bypassing permissions, and its default mode. */
type DriveHost = (Pick<NonNullable<StationView["host"]>, "allowBypass" | "defaultMode"> & { defaultRemoteControl?: boolean }) | null | undefined;
type DriveProps = { drive: Drive; setDrive: (d: Drive) => void; host: DriveHost; t: SessionsCopy; reachable?: boolean };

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

/**
 * The choices of a driven start; shown only for a station that drives sessions. Its fields take their places in the form's grid. On a
 * presence station whose door names agents (`reachable`), the agent it works as.
 */
export function DrivenFields({ drive, setDrive, host, t, reachable = false }: DriveProps) {
  const remote = drive.remoteControl ?? host?.defaultRemoteControl ?? false;
  return (
    <fieldset className="contents">
      <legend className="sr-only">{t.driveLegend}</legend>
      <RunField drive={drive} setDrive={setDrive} t={t} />
      <ModeField drive={drive} setDrive={setDrive} host={host} t={t} />
      <label className="grid gap-1.5 md:col-span-2">
        <span className="text-[0.8125rem] font-medium">
          {t.folder} <span className="font-normal text-muted-foreground">{t.optional}</span>
        </span>
        <Input value={drive.folder} placeholder={t.folderPlaceholder} onChange={e => setDrive({ ...drive, folder: e.target.value })} />
      </label>
      <label className="flex items-center gap-2 text-sm md:pb-2">
        <input type="checkbox" checked={remote} disabled={!drive.driven} onChange={e => setDrive({ ...drive, remoteControl: e.target.checked })} />
        {t.remoteControl}
      </label>
      {reachable && <ReachableField drive={drive} setDrive={setDrive} t={t} />}
    </fieldset>
  );
}

/** What the start action gets of the driven choices: nothing for a station that doesn't drive, no mode for a background start. */
function drivenArgs(drive: Drive | null) {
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

type StartProps = {
  t: SessionsCopy;
  stations: StationView[];
  /** This machine's stations in Spanwire's app; null in a browser. */
  doors?: LocalStation[] | null;
  /** The station chosen as the form opens: a hub station's id, or a door's `local:<name>`; else the first that can start. */
  first?: string;
  /** On a station's own page: only that station, with its door here when it has one. */
  single?: boolean;
  agents: Agent[];
  choices: WorkspaceChoices;
  maxText: number;
  onDone: Say;
  /** In a dialog: one column, without the card around it. */
  plain?: boolean;
};

/** What the form asks a session to start with. */
type StartChoices = { chosen: string; prompt: string; agent: string; workspaces: string[]; drive: Drive | null };

/** The choices as sent: workspaces only where the agent can join them, the drive only on a station that drives sessions. */
function requestOf(choices: StartChoices, joining: boolean, drives: boolean): StartChoices {
  const request: StartChoices = { ...choices, workspaces: [], drive: null };
  if (joining) {
    request.workspaces = choices.workspaces;
  }
  if (drives) {
    request.drive = choices.drive;
  }
  return request;
}

/** Starts a session from the form's choices; says how that went, and empties the first request once it started. */
async function startFrom({ chosen, prompt, agent, workspaces, drive }: StartChoices, setPrompt: (p: string) => void, onDone: Say, t: SessionsCopy) {
  const r = await actStart({ station: chosen, prompt, bindAgent: agent, workspaces, ...drivenArgs(drive) });
  if (!r.ok) {
    return () => onDone(false, `${t.failed} ${r.error}`);
  }
  return () => {
    setPrompt("");
    const where = { name: r.value.name, station: r.value.station };
    let said = fill(t.started, where);
    if (r.value.agent) {
      said = fill(t.startedAs, { ...where, agent: r.value.agent });
    }
    if (r.value.agent && r.value.workspaces.length) {
      said = `${said} ${fill(t.workspacesJoined, { agent: r.value.agent, workspaces: r.value.workspaces.join(", ") })}`;
    }
    onDone(true, said);
  };
}

/**
 * The workspaces the session's agent joins (#286): for a new agent the default (the workspaces of the agent picked last time, or the only
 * one), for an existing one those it is in, ticked and fixed, and more to add. Picking another agent starts the ticks over.
 */
function useWorkspaces(agents: Agent[], choices: WorkspaceChoices) {
  const [agent, setAgentId] = useState("");
  const [picked, setPicked] = useState<Set<string>>(() => new Set(choices.defaults));
  const locked = new Set(agents.find(a => a.id === agent)?.workspaces ?? []);
  const setAgent = (a: string) => {
    setAgentId(a);
    setPicked(new Set(a ? [] : choices.defaults));
  };
  return { agent, setAgent, picked, setPicked, locked, toJoin: [...picked].filter(id => !locked.has(id)) };
}

/** What a start through the hub asks and one over a door doesn't: the agent, the workspaces it joins, and how a driving station runs it. */
function HubFields({
  target,
  agents,
  places,
  joining,
  choices,
  ...driving
}: {
  target: StationView | null;
  agents: Agent[];
  places: ReturnType<typeof useWorkspaces>;
  joining: boolean;
  choices: WorkspaceChoices;
} & Omit<DriveProps, "host">) {
  const { t } = driving;
  return (
    <>
      <AgentField agents={agents} agent={places.agent} setAgent={places.setAgent} connects={!!target?.connectsAgents} t={t} />
      <div className="md:col-span-3">
        <WorkspaceTicks
          choices={choices.workspaces}
          picked={places.picked}
          setPicked={places.setPicked}
          locked={places.locked}
          disabled={!joining}
          whyDisabled={t.workspacesOldStation}
          w={workspacesWords(t)}
        />
      </div>
      {target?.drives && <DrivenFields {...driving} host={target.host} />}
    </>
  );
}

/** The form's choices, where it starts, and its submit. */
function useStartForm({ t, stations, doors = null, first = "", single = false, agents, choices, onDone }: StartProps) {
  const options = placesOf(stations, doors, single, t);
  const { place, shown, choose: setStation } = useChosenStation(options, first, t);
  const [prompt, setPrompt] = useState("");
  const places = useWorkspaces(agents, choices);
  const { agent } = places;
  const [pending, setPending] = useState(false);
  const [drive, setDrive] = useState<Drive>({ driven: true, mode: "", folder: "", remoteControl: null });
  const [localDrive, setLocalDrive] = useState<Drive>(FIRST_LOCAL_DRIVE);
  const startOverDoor = useDoorStart(t, onDone);
  const target = place?.hub ?? null;
  // A station too old for agents starts a new session with none: only an agent picked can join anything.
  const joining = !!target?.connectsAgents || !!agent;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!place?.enabled) {
      return;
    }
    setPending(true);
    let after: () => void;
    if (place.door) {
      after = await startOverDoor(place.door, prompt, localDrive, setPrompt);
    } else {
      after = await startFrom(
        requestOf({ chosen: place.value, prompt, agent, workspaces: places.toJoin, drive }, joining, !!target?.drives),
        setPrompt,
        onDone,
        t,
      );
    }
    setPending(false);
    after();
  }
  return { options: shown, setStation, prompt, setPrompt, places, pending, drive, setDrive, localDrive, setLocalDrive, place, target, joining, submit };
}

/** The form that starts a session on an online station, or over a door here; it says how that went through `onDone`. */
export function StartForm(props: StartProps) {
  const { t, agents, choices, maxText, plain = false } = props;
  const { options, setStation, prompt, setPrompt, places, pending, drive, setDrive, localDrive, setLocalDrive, place, target, joining, submit } =
    useStartForm(props);
  return (
    <form
      aria-labelledby="new-h"
      className={plain ? "flex flex-col gap-3 [&>button]:self-end" : `${CARD} grid items-end gap-3 px-5 py-4 md:grid-cols-4`}
      onSubmit={submit}
    >
      <h2 id="new-h" className="text-data font-semibold md:col-span-4">
        {t.startTitle}
      </h2>
      <StationField places={options} chosen={place?.value ?? ""} setStation={setStation} t={t} />
      {place?.overDoor ? (
        <>
          <p className="text-sm text-muted-foreground md:col-span-3">{t.thisMacStart}</p>
          <DrivenFields drive={localDrive} setDrive={setLocalDrive} host={place.door?.settings} t={t} reachable={namesAgents(place.door)} />
        </>
      ) : (
        <HubFields target={target} agents={agents} places={places} joining={joining} choices={choices} drive={drive} setDrive={setDrive} t={t} />
      )}
      <PromptField prompt={prompt} setPrompt={setPrompt} maxText={maxText} t={t} />
      <Button type="submit" disabled={pending || !place?.enabled} className="md:col-start-4 md:justify-self-end">
        <Icon icon={ACTION_ICONS.start} />
        {t.startButton}
      </Button>
    </form>
  );
}
