// A driven session's controls (#239, #268, #284, as in the Claude app): the context used as a ring and the ⋯ menu (where the conversation
// comes from, Open on claude.ai, Reload and Stop) in the header; the permission mode (switchable) and the model in the composer's + menu.
// The plan and subagents stay beside the conversation, in SessionPanels.
import { useRouter } from "@/client/navigation";
import { useState } from "react";
import type { DrivenView, WorkspaceChoices } from "@/client/types";
import { fill } from "@/components/fill";
import { ACTION_ICONS } from "@/components/icons";
import { RowMenu } from "@/components/RowMenu";
import { useToast } from "@/components/shell/Toasts";
import { Button } from "@/components/ui/button";
import { DropdownMenuLabel } from "@/components/ui/dropdown-menu";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Dialog } from "../../SessionDialogs";
import { useWorkspacesPicker, type Place } from "../../Workspaces";
import type { WorkspacesWords } from "../../workspaces-words";
import { selectionText } from "../../selection";
import { useSessionSource } from "./session-source";
import type { SessionCopy } from "./copy";

const BYPASS = "bypassPermissions";
const number = (n: number) => n.toLocaleString();

/** The words for stopping this session, filled in by the page from the Sessions copy. */
export type StopWords = { label: string; title: string; kept: string; keep: string; confirm: string; done: string };

/** The permission mode, switched at once; bypass only where the station allows it. */
function ModeField({ session, current, t }: { session: DrivenView; current: string; t: SessionCopy }) {
  const say = useToast();
  const source = useSessionSource();
  const [busy, setBusy] = useState(false);
  const modes = session.modes.filter(m => m.id !== BYPASS || session.allowBypass);
  if (!modes.some(m => m.id === current)) {
    modes.unshift({ id: current, name: current });
  }
  async function change(next: string) {
    setBusy(true);
    const r = await source.mode(next);
    setBusy(false);
    say(r.ok, r.ok ? fill(t.modeChanged, { mode: next }) : `${t.failed} ${r.error}`);
  }
  return (
    <label className="grid gap-1 text-sm">
      <span className="text-muted-foreground">{t.mode}</span>
      <NativeSelect
        wrapperClassName="w-full"
        className="h-8 rounded-full bg-muted text-[13px]"
        value={current}
        disabled={busy || session.status === "stopped"}
        onChange={e => change(e.target.value)}
      >
        {modes.map(m => (
          <NativeSelectOption key={m.id} value={m.id}>
            {m.name || m.id}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  );
}

type StopDialogProps = { open: boolean; busy: boolean; words: StopWords; onClose: () => void; onStop: () => void };

/** The confirmation before Stop. */
function StopDialog({ open, busy, words, onClose, onStop }: StopDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} labelledBy="stop-session-h">
      <h2 id="stop-session-h" className="text-lg font-semibold">
        {words.title}
      </h2>
      <p className="text-sm text-muted-foreground">{words.kept}</p>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          {words.keep}
        </Button>
        <Button type="button" variant="destructive" disabled={busy} onClick={onStop}>
          {words.confirm}
        </Button>
      </div>
    </Dialog>
  );
}

/** Stopping the session: whether its confirmation is open, and the stop itself. */
function useStop(words: StopWords) {
  const say = useToast();
  const source = useSessionSource();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  async function confirm() {
    setBusy(true);
    const r = await source.stop();
    setBusy(false);
    setOpen(false);
    say(r.ok, r.ok ? words.done : r.error);
    router.refresh();
  }
  return { open, setOpen, busy, confirm };
}

/** Reloading the session (#245): it restarts and reads its plugins, skills and MCP servers again; only while it is idle or stopped. */
function useReload(session: DrivenView, t: SessionCopy) {
  const say = useToast();
  const source = useSessionSource();
  const [busy, setBusy] = useState(false);
  const ready = session.stationOnline && session.status !== "working" && session.status !== "waiting";
  async function run() {
    setBusy(true);
    const r = await source.reload();
    setBusy(false);
    say(r.ok, r.ok ? t.reloaded : `${t.failed} ${r.error}`);
  }
  return { disabled: busy || !ready, run };
}

/** The session's ⋯ menu in the header: where the conversation comes from, open it on claude.ai, Reload, Workspaces… (#286), and Stop behind a confirmation (the conversation stays on the station). */
export function SessionMenu({
  session,
  words,
  source,
  workspaces,
  t,
}: {
  session: DrivenView;
  words: StopWords;
  source: string;
  workspaces: AgentWorkspaces;
  t: SessionCopy;
}) {
  const { open, setOpen, busy, confirm } = useStop(words);
  const reloading = useReload(session, t);
  const router = useRouter();
  // The page's intro names the agent's workspaces: it is drawn again once the agent joined more.
  const picker = useWorkspacesPicker({ ...workspaces, onJoined: () => router.refresh() });
  const remote = session.remoteUrl;
  return (
    <>
      <RowMenu
        label={t.more}
        extra={
          <DropdownMenuLabel className="max-w-64 text-label font-normal text-muted-foreground" data-testid="conversation-source">
            {source}
          </DropdownMenuLabel>
        }
        actions={[
          Boolean(remote) && { label: t.openRemote, icon: ACTION_ICONS.external, onSelect: () => window.open(remote!, "_blank", "noreferrer") },
          { label: t.reload, icon: ACTION_ICONS.refresh, disabled: reloading.disabled, onSelect: reloading.run },
          picker.action,
          {
            label: words.label,
            icon: ACTION_ICONS.stop,
            danger: true,
            disabled: session.status === "stopped" || !session.stationOnline,
            onSelect: () => setOpen(true),
          },
        ]}
      />
      <StopDialog open={open} busy={busy} words={words} onClose={() => setOpen(false)} onStop={confirm} />
      {picker.dialog}
    </>
  );
}

/** How much of the context window is used, as the Claude app's ring in the header with the share beside it; the numbers on hover and for screen readers. */
export function ContextRing({ used, size, t }: { used: number; size: number; t: SessionCopy }) {
  const share = Math.min(1, used / size);
  const words = fill(t.contextUsed, { used: number(used), size: number(size) });
  return (
    <span className="flex items-center gap-1.5 rounded-full px-1.5 text-sm" title={words} data-testid="context-ring">
      <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 -rotate-90">
        <circle cx="10" cy="10" r="8" fill="none" strokeWidth="3" className="stroke-muted" />
        <circle cx="10" cy="10" r="8" fill="none" strokeWidth="3" pathLength={100} strokeDasharray={`${share * 100} 100`} className="stroke-foreground" />
      </svg>
      <meter className="sr-only" min={0} max={size} value={used} aria-label={t.context} />
      <span className="sr-only">{words}</span>
      <span aria-hidden="true" className="tabular-nums text-label text-muted-foreground">
        {fill(t.contextShare, { percent: String(Math.round(share * 100)) })}
      </span>
    </span>
  );
}

/** The session's agent and its workspaces, for the ⋯ menu's Workspaces… (#286). */
export type AgentWorkspaces = { agent: string | null; places: Place[]; choices: WorkspaceChoices["workspaces"]; w: WorkspacesWords };

/** The mode, the model and the connectors, in the composer's + menu: the mode switches at once, the model and connectors are what the session runs with (ADR 0071). */
export function SessionSettings({ session, current, t }: { session: DrivenView; current: string; t: SessionCopy }) {
  return (
    <div className="grid gap-2" data-testid="session-settings">
      <ModeField session={session} current={current} t={t} />
      <p className="text-sm">
        <span className="text-muted-foreground">{t.model} </span>
        {session.model ?? t.defaultModel}
      </p>
      <p className="text-sm" data-testid="session-selection">
        <span className="text-muted-foreground">{t.connectors} </span>
        {selectionText(session.selection, t)}
      </p>
    </div>
  );
}
