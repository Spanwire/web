// The Tasks page's hook (#453, Spanwire ADR 0090): the person's workspaces and the one the board shows (`?workspace=`, else the first), its
// tasks live from /api/live/tasks, the person's stations and sessions live from /api/live/sessions (a holder's "needs you" is read there,
// never from the task), and adding a task. A hub without tasks makes the page say so, and nothing else breaks.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { call, follow, type StreamState } from "@/client/hub";
import { useSearchParams } from "@/client/navigation";
import type { SessionsList, StationView, TaskBoard, Workspace } from "@/client/types";
import { askUntilKnown, useTasksKnown } from "@/components/shell/has-tasks";
import { postTask } from "./actions";

/** The stations a task may name: the person's own that send their sessions to Spanwire, by name. */
export const taskStations = (stations: StationView[]): StationView[] =>
  stations.filter(s => s.boundary === "connected").sort((a, b) => a.name.localeCompare(b.name));

/** The agent a task gets when none is chosen: the hub's default, offered as the empty choice. */
export const DEFAULT_AGENT = "claude-code";

/** The other agents those stations offer, each once, by name; the default is the empty choice, so it isn't listed twice. */
export function taskAgents(stations: StationView[]): { id: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const a of stations.flatMap(s => s.host?.agents ?? [])) {
    if (a.id !== DEFAULT_AGENT) {
      seen.set(a.id, a.name);
    }
  }
  return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}

/** The workspace the board shows: the one the address names while the person is in it, else their first. */
export const shownWorkspace = (workspaces: Workspace[], asked: string | null): Workspace | undefined => workspaces.find(w => w.id === asked) ?? workspaces[0];

/** The person's workspaces, or null when the hub didn't answer them. */
export const readWorkspaces = (): Promise<Workspace[] | null> => call("listWorkspaces").then(r => (r.ok ? r.value.workspaces : null));

/** The person's workspaces: undefined while asked, null while the hub doesn't answer them (asked again every 10 seconds). */
function useWorkspaces() {
  const [workspaces, setWorkspaces] = useState<Workspace[] | null | undefined>(undefined);
  useEffect(() => askUntilKnown(readWorkspaces, setWorkspaces), []);
  return workspaces;
}

/** How long the board's stream may be down before the page says so, as the Stations page does. */
export const LOST_AFTER_MS = 20_000;

/** Whether a stream has been down for LOST_AFTER_MS. */
function useLost(state: StreamState, on: boolean) {
  const now = useRef(state);
  const [lost, setLost] = useState(false);
  useEffect(() => {
    now.current = state;
  }, [state]);
  useEffect(() => {
    if (!on) {
      return undefined;
    }
    const check = setInterval(() => {
      setLost(now.current !== "live");
    }, LOST_AFTER_MS);
    return () => clearInterval(check);
  }, [on]);
  return lost && state !== "live";
}

/** A workspace's tasks, live; null until the first arrive; `lost` once the stream has been down for 20 seconds. */
function useLiveTasks(workspace: string | undefined, on: boolean) {
  const [got, setGot] = useState<{ workspace: string; board: TaskBoard } | null>(null);
  const [state, setState] = useState<StreamState>("connecting");
  useEffect(() => {
    if (!workspace || !on) {
      return undefined;
    }
    const show = (board: TaskBoard) => {
      setGot({ workspace, board });
    };
    return follow("/api/live/tasks", { tasks: show }, { workspace }, setState);
  }, [workspace, on]);
  const lost = useLost(state, !!workspace && on);
  return { board: got && got.workspace === workspace ? got.board : null, lost };
}

/** The person's stations and sessions, live. */
function useLiveStations(on: boolean) {
  const [list, setList] = useState<SessionsList>({ stations: [], sessions: [] });
  useEffect(() => {
    if (!on) {
      return undefined;
    }
    return follow("/api/live/sessions", { sessions: setList });
  }, [on]);
  return list;
}

/** One workspace's board, live, with the person's stations and sessions, and adding a task to it; nothing is asked while `on` is false. */
export function useWorkspaceTasks(workspace: string | undefined, on: boolean) {
  const { board, lost } = useLiveTasks(workspace, on);
  const { stations, sessions } = useLiveStations(on);
  const mine = useMemo(() => taskStations(stations), [stations]);
  const add = useCallback((input: { text: string; station: string; agent: string }) => postTask({ ...input, workspace: workspace ?? "" }), [workspace]);
  return { board, lost, sessions, stations: mine, agents: taskAgents(mine), add };
}

/** What a workspace's board shows, and adding a task to it. */
export type WorkspaceTasks = ReturnType<typeof useWorkspaceTasks>;

/** What the Tasks page shows, and adding a task to the workspace it shows. */
export function useTasks() {
  const params = useSearchParams();
  const available = useTasksKnown();
  const workspaces = useWorkspaces();
  const workspace = workspaces ? shownWorkspace(workspaces, params.get("workspace")) : undefined;
  return { available, workspaces, workspace, ...useWorkspaceTasks(workspace?.id, available === true) };
}
