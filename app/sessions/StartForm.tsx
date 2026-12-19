// The Sessions page's form that starts a session: on which station, as which agent, how it runs, with which first request; Start last.
import { useState, type FormEvent } from "react";
import type { StationView, WorkspaceChoices } from "@/client/types";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { start as actStart } from "./actions";
import type { SessionsCopy } from "./copy";
import type { Say } from "./SessionDialogs";
import { CARD } from "./session-text";
import { WorkspaceTicks } from "./Workspaces";
import { workspacesWords } from "./workspaces-words";

/** One of the person's agents, with the ids of the workspaces it is in. */
export type StartAgent = { id: string; name: string; workspaces: string[] };
type Agent = StartAgent;

/** The station to start on: the online ones, the offline ones shown but not choosable. */
function StationField({ stations, chosen, setStation, t }: { stations: StationView[]; chosen: string; setStation: (id: string) => void; t: SessionsCopy }) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[0.8125rem] font-medium">{t.station}</span>
      <NativeSelect value={chosen} onChange={e => setStation(e.target.value)} required>
        {stations.map(s => (
          <NativeSelectOption key={s.id} value={s.id} disabled={!s.online}>
            {s.online ? s.name : `${s.name} ${t.offlineSuffix}`}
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

/** How a session on a station that drives sessions starts: driven or in the background, its mode, folder and Remote Control. */
export type Drive = { driven: boolean; mode: string; folder: string; remoteControl: boolean };
const MODES = ["auto", "default", "acceptEdits", "plan"];

/** What the driven fields need of the station: whether it allows bypassing permissions, and its default mode. */
type DriveHost = Pick<NonNullable<StationView["host"]>, "allowBypass" | "defaultMode"> | null | undefined;
type DriveProps = { drive: Drive; setDrive: (d: Drive) => void; host: DriveHost; t: SessionsCopy };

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

/** The choices of a driven start; shown only for a station that drives sessions. Its fields take their places in the form's grid. */
export function DrivenFields({ drive, setDrive, host, t }: DriveProps) {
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
        <input type="checkbox" checked={drive.remoteControl} disabled={!drive.driven} onChange={e => setDrive({ ...drive, remoteControl: e.target.checked })} />
        {t.remoteControl}
      </label>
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
  // No mode chosen: the station's default mode (its settings).
  const { mode, ...rest } = drive;
  return mode ? drive : rest;
}

type StartProps = {
  t: SessionsCopy;
  stations: StationView[];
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

/** The form that starts a session on an online station; it says how that went through `onDone`. */
export function StartForm({ t, stations, agents, choices, maxText, onDone, plain = false }: StartProps) {
  const firstOnline = stations.find(s => s.online)?.id ?? "";
  const [station, setStation] = useState(firstOnline);
  const [prompt, setPrompt] = useState("");
  const places = useWorkspaces(agents, choices);
  const { agent, setAgent } = places;
  const [pending, setPending] = useState(false);
  const [drive, setDrive] = useState<Drive>({ driven: true, mode: "", folder: "", remoteControl: true });
  const chosen = stations.find(s => s.id === station && s.online) ? station : firstOnline;
  const target = stations.find(s => s.id === chosen);
  // A station too old for agents starts a new session with none: only an agent picked can join anything.
  const joining = !!target?.connectsAgents || !!agent;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    const after = await startFrom(requestOf({ chosen, prompt, agent, workspaces: places.toJoin, drive }, joining, !!target?.drives), setPrompt, onDone, t);
    setPending(false);
    after();
  }
  return (
    <form
      aria-labelledby="new-h"
      className={plain ? "flex flex-col gap-3 [&>button]:self-end" : `${CARD} grid items-end gap-3 px-5 py-4 md:grid-cols-4`}
      onSubmit={submit}
    >
      <h2 id="new-h" className="text-data font-semibold md:col-span-4">
        {t.startTitle}
      </h2>
      <StationField stations={stations} chosen={chosen} setStation={setStation} t={t} />
      <AgentField agents={agents} agent={agent} setAgent={setAgent} connects={!!target?.connectsAgents} t={t} />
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
      {target?.drives && <DrivenFields drive={drive} setDrive={setDrive} host={target.host} t={t} />}
      <PromptField prompt={prompt} setPrompt={setPrompt} maxText={maxText} t={t} />
      <Button type="submit" disabled={pending || !chosen} className="md:col-start-4 md:justify-self-end">
        <Icon icon={ACTION_ICONS.start} />
        {t.startButton}
      </Button>
    </form>
  );
}
