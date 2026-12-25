// The Tasks page's hook (#453, Spanwire ADR 0090): the person's workspaces and the one the board shows (`?workspace=`, else the first), its
// tasks live from /api/live/tasks, the person's stations and sessions live from /api/live/sessions (a holder's "needs you" is read there,
// never from the task), and adding a task. A hub without tasks makes the page say so, and nothing else breaks.
import { useCallback, useEffect, useMemo, useState } from "react";
import { call, follow, type StreamState } from "@/client/hub";
import { useSearchParams } from "@/client/navigation";
import type { SessionsList, StationView, TaskBoard, Workspace } from "@/client/types";
import { hasTasks } from "@/components/shell/has-tasks";
import { postTask } from "./actions";

/** The stations a task may name: the person's own that send their sessions to Spanwire, by name. */
export const taskStations = (stations: StationView[]): StationView[] =>
  stations.filter(s => s.boundary === "connected").sort((a, b) => a.name.localeCompare(b.name));

/** The agents the person's stations offer, each once, Claude Code first. */
export function taskAgents(stations: StationView[]): { id: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const a of stations.flatMap(s => s.host?.agents ?? [])) {
    seen.set(a.id, a.name);
  }
  const rank = (id: string) => (id === "claude-code" ? 0 : 1);
  return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name));
}

/** The workspace the board shows: the one the address names while the person is in it, else their first. */
export const shownWorkspace = (workspaces: Workspace[], asked: string | null): Workspace | undefined => workspaces.find(w => w.id === asked) ?? workspaces[0];

/** The person's workspaces, once. */
function useWorkspaces() {
  const [workspaces, setWorkspaces] = useState<Workspace[] | null>(null);
  useEffect(() => {
    void call("listWorkspaces").then(r => setWorkspaces(r.ok ? r.value.workspaces : []));
  }, []);
  return workspaces;
}

/** A workspace's tasks, live; null until the first arrive. */
function useLiveTasks(workspace: string | undefined, on: boolean) {
  const [got, setGot] = useState<{ workspace: string; board: TaskBoard } | null>(null);
  const [live, setLive] = useState<StreamState>("connecting");
  useEffect(
    () => (workspace && on ? follow("/api/live/tasks", { tasks: b => setGot({ workspace, board: b as TaskBoard }) }, { workspace }, setLive) : undefined),
    [workspace, on],
  );
  return { board: got && got.workspace === workspace ? got.board : null, live };
}

/** The person's stations and sessions, live. */
function useLiveStations(on: boolean) {
  const [list, setList] = useState<SessionsList>({ stations: [], sessions: [] });
  useEffect(() => (on ? follow("/api/live/sessions", { sessions: setList }) : undefined), [on]);
  return list;
}

/** Whether the hub has tasks: null until it said. */
function useAvailable() {
  const [available, setAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    void hasTasks().then(setAvailable);
  }, []);
  return available;
}

/** What the Tasks page shows, and adding a task to the workspace it shows. */
export function useTasks() {
  const params = useSearchParams();
  const available = useAvailable();
  const workspaces = useWorkspaces();
  const workspace = workspaces ? shownWorkspace(workspaces, params.get("workspace")) : undefined;
  const { board, live } = useLiveTasks(workspace?.id, available === true);
  const { stations, sessions } = useLiveStations(available === true);
  const mine = useMemo(() => taskStations(stations), [stations]);
  const add = useCallback((input: { text: string; station: string; agent: string }) => postTask({ ...input, workspace: workspace?.id ?? "" }), [workspace?.id]);
  return { available, workspaces, workspace, board, live, sessions, stations: mine, agents: taskAgents(stations), add };
}
