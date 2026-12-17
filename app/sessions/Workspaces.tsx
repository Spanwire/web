// A session agent's workspaces (#286): the ticks the Start session dialog and the Workspaces… picker share, the picker itself (an item of a
// session's ⋯ menu, on the Sessions page and on a driven session's page) and the agent line's words. Both join through the one domain
// function behind start_session, joinWorkspaces; neither takes an agent out of a workspace (that stays on the Agents page).
import { useId, useState, type ReactNode } from "react";
import type { SessionView, WorkspaceChoices } from "@/client/types";
import { fill } from "@/components/fill";
import { NAV_ICONS } from "@/components/icons";
import type { RowAction } from "@/components/RowMenu";
import { useToast } from "@/components/shell/Toasts";
import { Button } from "@/components/ui/button";
import { DialogTitle } from "@/components/ui/dialog";
import { joinWorkspaces } from "./actions";
import type { SessionsCopy } from "./copy";
import { workspacesWords, type WorkspacesWords } from "./workspaces-words";
import { Dialog } from "./SessionDialogs";

/** A workspace the agent is in, by id and name. */
export type Place = { id: string; name: string };

/** The agent line's words for its workspaces: "in A, B", or "no workspace" as a hint that it can't message anyone yet. */
export function AgentPlaces({ places, w }: { places: Place[]; w: WorkspacesWords }) {
  if (!places.length) {
    return (
      <span title={w.noWorkspaceHint} data-testid="no-workspace">
        {w.noWorkspace}
      </span>
    );
  }
  return <span>{fill(w.inWorkspaces, { workspaces: places.map(p => p.name).join(", ") })}</span>;
}

type TicksProps = {
  choices: WorkspaceChoices["workspaces"];
  /** The workspaces ticked to join. */
  picked: Set<string>;
  setPicked: (p: Set<string>) => void;
  /** The ones the agent is in already: ticked, and not to be unticked here. */
  locked?: Set<string>;
  disabled?: boolean;
  whyDisabled?: string;
  w: WorkspacesWords;
};

/** A set with the id in it or out of it. */
const toggled = (set: Set<string>, id: string, on: boolean) => {
  const next = new Set(set);
  if (on) {
    next.add(id);
  } else {
    next.delete(id);
  }
  return next;
};

/** One tick per workspace the person reaches, with its organization when there are several. */
export function WorkspaceTicks({ choices, picked, setPicked, locked = new Set(), disabled = false, whyDisabled, w }: TicksProps) {
  const orgs = new Set(choices.map(c => c.org)).size > 1;
  const hintId = useId();
  return (
    <fieldset className="grid gap-1.5" disabled={disabled} aria-describedby={hintId}>
      <legend className="mb-1.5 text-[0.8125rem] font-medium">{w.workspaces}</legend>
      {!choices.length && <span className="text-xs text-muted-foreground">{w.workspacesNone}</span>}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {choices.map(c => (
          <label key={c.id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={locked.has(c.id) || picked.has(c.id)}
              disabled={locked.has(c.id)}
              onChange={e => setPicked(toggled(picked, c.id, e.target.checked))}
            />
            {c.name}
            {orgs && <span className="text-label text-muted-foreground">{c.org}</span>}
          </label>
        ))}
      </div>
      <span id={hintId} className="text-xs text-muted-foreground">
        {(disabled && whyDisabled) || w.workspacesHint}
      </span>
    </fieldset>
  );
}

type PickerProps = {
  /** The agent's name; null when the session has none, and there is nothing to pick for. */
  agent: string | null;
  places: Place[];
  choices: WorkspaceChoices["workspaces"];
  w: WorkspacesWords;
  /** After it joined: the workspaces it is in now, so the agent line shows them before the next live update. */
  onJoined?: (places: Place[]) => void;
};

type DialogProps = Omit<PickerProps, "agent" | "places"> & { agent: string; locked: Set<string>; close: () => void };

/** Joining the workspaces ticked: busy while it runs, the error of the last try, and on success the toast and onJoined. */
function useJoin({ agent, choices, w, onJoined, locked, close }: DialogProps) {
  const say = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(ids: string[]) {
    setBusy(true);
    const r = await joinWorkspaces({ agent, workspaces: ids });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    close();
    onJoined?.(choices.filter(c => locked.has(c.id) || ids.includes(c.id)).map(c => ({ id: c.id, name: c.name })));
    const names = choices.filter(c => r.value.joined.includes(c.id)).map(c => c.name);
    say(true, fill(w.workspacesJoined, { agent: r.value.agent, workspaces: names.join(", ") }));
  }
  return { busy, error, run };
}

/** The picker's dialog: the ticks, Join, and the error of the last try. */
function PickerDialog(p: DialogProps) {
  const { agent, choices, w, locked, close } = p;
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const { busy, error, run } = useJoin(p);
  const ids = [...picked].filter(id => !locked.has(id));
  return (
    <>
      <DialogTitle id="workspaces-h">{fill(w.workspacesTitle, { agent })}</DialogTitle>
      <p className="text-sm text-muted-foreground">{fill(w.workspacesBody, { agent })}</p>
      <WorkspaceTicks choices={choices} picked={picked} setPicked={setPicked} locked={locked} w={w} />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {w.failed} {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={close}>
          {w.cancel}
        </Button>
        <Button type="button" disabled={busy || !ids.length} onClick={() => run(ids)}>
          {w.workspacesJoin}
        </Button>
      </div>
    </>
  );
}

/** The ⋯ menu's "Workspaces…" and its dialog; no action for a session without an agent. */
export function useWorkspacesPicker({ agent, places, ...rest }: PickerProps): { action: RowAction | false; dialog: ReactNode } {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const dialog = agent && (
    <Dialog open={open} onClose={close} labelledBy="workspaces-h">
      <PickerDialog agent={agent} locked={new Set(places.map(p => p.id))} close={close} {...rest} />
    </Dialog>
  );
  return { action: !!agent && { label: rest.w.workspacesMenu, icon: NAV_ICONS.workspaces, onSelect: () => setOpen(true) }, dialog };
}

/** The ⋯ menu's Workspaces… and its dialog. */
export type Picker = ReturnType<typeof useWorkspacesPicker>;

/** A session row's agent and its workspaces, and the picker for them; what the picker joined shows at once, until the live list says so too. */
export function useRowWorkspaces(x: SessionView, choices: WorkspaceChoices["workspaces"], t: SessionsCopy): { places: Place[]; picker: Picker } {
  const [joined, setJoined] = useState<{ was: Place[]; now: Place[] } | null>(null);
  const places = joined && joined.was === x.agentWorkspaces ? joined.now : x.agentWorkspaces;
  const picker = useWorkspacesPicker({ agent: x.agent, places, choices, w: workspacesWords(t), onJoined: now => setJoined({ was: x.agentWorkspaces, now }) });
  return { places, picker };
}

/** The row's agent line: " · agent X · in A, B", or "· no workspace". */
export function AgentLine({ agent, places, t }: { agent: string; places: Place[]; t: SessionsCopy }) {
  return (
    <>
      {` · ${fill(t.agentBadge, { name: agent })} · `}
      <AgentPlaces places={places} w={workspacesWords(t)} />
    </>
  );
}
