// The Sessions page's form that starts a session: on which station, as which agent, how it runs, with which first request; Start last.
// In Spanwire's app this machine's stations are in its list too (#364): one whose sessions don't go to the hub starts over its door, without
// an agent or workspaces, which only the hub gives a session (#320, ADR 0065).
import { useState, type FormEvent } from "react";
import type { CodingAgent, StationView, WorkspaceChoices } from "@/client/types";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { start as actStart } from "./actions";
import type { LocalStation } from "@/client/local";
import { FIRST_LOCAL_DRIVE, namesAgents, placesOf, useChosenStation, useDoorStart, type Place } from "./start-places";
import type { SessionsCopy } from "./copy";
import type { Say } from "./SessionDialogs";
import { CARD } from "./session-text";
import { DrivenFields, drivenArgs, type Drive } from "./DrivenFields";
import { WorkspaceTicks } from "./Workspaces";
import { workspacesWords } from "./workspaces-words";
import { OfferTicks } from "./ConnectorTicks";
import { sentSelection } from "./selection";
import { useTicks, type Ticking } from "./use-ticks";
import { AgentChoice, useCodingAgent } from "./AgentChoice";
import { codingAgentArg, driveFor } from "./coding-agents";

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

/** What the form asks a session to start with; `codingAgent` is the agent that runs it (#443), `agent` the Spanwire agent it works as. */
type StartChoices = { chosen: string; prompt: string; agent: string; workspaces: string[]; drive: Drive | null; codingAgent: CodingAgent | null };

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
async function startFrom(choices: StartChoices, setPrompt: (p: string) => void, onDone: Say, t: SessionsCopy) {
  const { chosen, prompt, agent, workspaces, drive, codingAgent } = choices;
  const r = await actStart({ station: chosen, prompt, bindAgent: agent, workspaces, ...drivenArgs(drive), ...codingAgentArg(drive, codingAgent) });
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
function HubFields({ form, agents, choices, t }: { form: StartFormState; agents: Agent[]; choices: WorkspaceChoices; t: SessionsCopy }) {
  const { target, places, joining, ticking, drive, setDrive, coding } = form;
  const drives = target?.boundary === "connected";
  return (
    <>
      <AgentField agents={agents} agent={places.agent} setAgent={places.setAgent} connects={drives} t={t} />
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
      {drives && <AgentChoice agents={coding.agents} chosen={coding.chosen} onChoose={coding.choose} t={t} />}
      {drives && <DrivenFields drive={drive} setDrive={setDrive} host={target.host} agent={coding.chosen} t={t} />}
      {drives && drive.driven && coding.chosen?.connectors !== false && <OfferTicks ticking={ticking} t={t} />}
    </>
  );
}

/** A start over this Mac's door: what it says, and how the session runs. */
function DoorFields({ form, t }: { form: StartFormState; t: SessionsCopy }) {
  const door = form.place?.door ?? null;
  return (
    <>
      <p className="text-sm text-muted-foreground md:col-span-3">{t.thisMacStart}</p>
      <DrivenFields drive={form.localDrive} setDrive={form.setLocalDrive} host={door?.settings} t={t} reachable={namesAgents(door)} />
    </>
  );
}

/** The start's drive settings with the connectors and plugins ticked (#338); none for a background start. */
const withSelection = (drive: Drive, ticking: Ticking): Drive => ({ ...drive, selection: sentSelection(ticking.selection, drive.driven) });

/** The form's choices, where it starts, and its submit. */
function useStartForm({ t, stations, doors = null, first = "", single = false, agents, choices, onDone }: StartProps) {
  const { place, shown: options, choose: setStation } = useChosenStation(placesOf(stations, doors, single, t), first, t);
  const [prompt, setPrompt] = useState("");
  const places = useWorkspaces(agents, choices);
  const [pending, setPending] = useState(false);
  const [drive, setDrive] = useState<Drive>({ driven: true, mode: "", folder: "", remoteControl: null });
  const [localDrive, setLocalDrive] = useState<Drive>(FIRST_LOCAL_DRIVE);
  const startOverDoor = useDoorStart(t, onDone);
  const target = place?.hub ?? null;
  const ticking = useTicks(target);
  const coding = useCodingAgent(target, drive, setDrive);
  // A station too old for agents starts a new session with none: only an agent picked can join anything.
  const joining = target?.boundary === "connected" || !!places.agent;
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
      const sent = driveFor(withSelection(drive, ticking), coding.chosen);
      const request = { chosen: place.value, prompt, agent: places.agent, workspaces: places.toJoin, drive: sent, codingAgent: coding.chosen };
      after = await startFrom(requestOf(request, joining, target?.boundary === "connected"), setPrompt, onDone, t);
    }
    setPending(false);
    after();
  }
  return {
    options,
    setStation,
    prompt,
    setPrompt,
    places,
    pending,
    drive,
    setDrive,
    localDrive,
    setLocalDrive,
    place,
    target,
    joining,
    ticking,
    coding,
    submit,
  };
}

/** What the start form's hook gives its parts. */
type StartFormState = ReturnType<typeof useStartForm>;

/** The form that starts a session on an online station, or over a door here; it says how that went through `onDone`. */
export function StartForm(props: StartProps) {
  const { t, agents, choices, maxText, plain = false } = props;
  const form = useStartForm(props);
  const { place } = form;
  return (
    <form
      aria-labelledby="new-h"
      className={plain ? "flex flex-col gap-3 [&>button]:self-end" : `${CARD} grid items-end gap-3 px-5 py-4 md:grid-cols-4`}
      onSubmit={form.submit}
    >
      <h2 id="new-h" className="text-data font-semibold md:col-span-4">
        {t.startTitle}
      </h2>
      <StationField places={form.options} chosen={place?.value ?? ""} setStation={form.setStation} t={t} />
      {place?.overDoor ? <DoorFields form={form} t={t} /> : <HubFields form={form} agents={agents} choices={choices} t={t} />}
      <PromptField prompt={form.prompt} setPrompt={form.setPrompt} maxText={maxText} t={t} />
      <Button type="submit" disabled={form.pending || !place?.enabled} className="md:col-start-4 md:justify-self-end">
        <Icon icon={ACTION_ICONS.start} />
        {t.startButton}
      </Button>
    </form>
  );
}
