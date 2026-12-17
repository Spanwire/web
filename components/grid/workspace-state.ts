// The workspace view's state in the browser: the view kept live through /api/live/workspace, what just arrived, the pause, and the glyph
// rain's switch.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { follow } from "@/client/hub";
import type { GridMessage, WorkspaceGrid } from "@/client/types";
import { logRows } from "./MessageLog";
import { useReducedMotion } from "./motion";

const RAIN_KEY = "spanwire.rain";

/** Where the live stream stands, which the log's header says in words. */
export type LiveState = "connecting" | "live" | "lost";

const keysOf = (g: WorkspaceGrid) => [...g.messages.map(m => `m${m.id}`), ...(g.rejected ?? []).map(r => `r${r.id}`)];

const subscribeRain = (change: () => void) => {
  window.addEventListener("storage", change);
  return () => window.removeEventListener("storage", change);
};

/**
 * The workspace as the server last sent it, live: the whole view on every change, and what is new (`incoming` for the wires, `fresh` for the
 * log's flash), unless paused. Pausing freezes what is shown while the view underneath keeps up.
 */
export function useLiveGrid(initial: WorkspaceGrid) {
  const [grid, setGrid] = useState(initial);
  const [live, setLive] = useState<LiveState>("connecting");
  const [paused, setPaused] = useState(false);
  const [frozen, setFrozen] = useState<WorkspaceGrid | null>(null);
  const [incoming, setIncoming] = useState<GridMessage[]>([]);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const seen = useRef(new Set(keysOf(initial)));
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  useEffect(() => followGrid(initial.workspace.id, { setLive, setGrid, setIncoming, setFresh }, seen.current, () => pausedRef.current), [initial.workspace.id]);
  const togglePause = () => {
    setFrozen(paused ? null : grid);
    setPaused(!paused);
  };
  return { grid, shown: paused && frozen ? frozen : grid, live, paused, togglePause, incoming: paused ? [] : incoming, fresh };
}

type Setters = {
  setLive: (s: LiveState) => void;
  setGrid: (g: WorkspaceGrid) => void;
  setIncoming: (m: GridMessage[]) => void;
  setFresh: (keys: Set<string>) => void;
};

/** Opens the workspace's event stream and hands each view to the setters; returns what closes it. */
function followGrid(workspaceId: string, set: Setters, seen: Set<string>, isPaused: () => boolean): () => void {
  let clear: ReturnType<typeof setTimeout> | undefined;
  const shown = (next: WorkspaceGrid) => {
    set.setLive("live");
    set.setGrid(next);
    const keys = keysOf(next);
    const added = keys.filter(k => !seen.has(k));
    keys.forEach(k => seen.add(k));
    if (!added.length || isPaused()) {
      return;
    }
    set.setIncoming(next.messages.filter(m => added.includes(`m${m.id}`)).reverse());
    set.setFresh(new Set(added));
    clearTimeout(clear);
    clear = setTimeout(() => set.setFresh(new Set()), 1500);
  };
  const stop = follow("/api/live/workspace", { workspace: shown }, { id: workspaceId }, set.setLive);
  return () => {
    clearTimeout(clear);
    stop();
  };
}

/** The rain switch, kept in the browser (localStorage) and on until switched off. */
export function useRain() {
  const rain = useSyncExternalStore(
    subscribeRain,
    () => localStorage.getItem(RAIN_KEY) !== "off",
    () => true,
  );
  const toggleRain = () => {
    localStorage.setItem(RAIN_KEY, rain ? "off" : "on");
    window.dispatchEvent(new StorageEvent("storage", { key: RAIN_KEY }));
  };
  return { rain, toggleRain };
}

const WIDE = "(min-width: 73.75rem)";

function firstSelected(g: WorkspaceGrid): string | null {
  const live = g.agents.find(a => a.status === "live" && a.mine);
  return (live ?? g.agents.find(a => a.status !== "person") ?? g.agents[0])?.id ?? null;
}

/** Everything the workspace view keeps: the live view, the log's rows, the rain, the selected agent and whether the drawer is open. */
export function useWorkspace(initial: WorkspaceGrid) {
  const reduce = useReducedMotion();
  const view = useLiveGrid(initial);
  const { rain, toggleRain } = useRain();
  const [selected, setSelected] = useState<string | null>(() => firstSelected(initial));
  const [drawer, setDrawer] = useState(false);
  const { shown, grid } = view;
  const rows = useMemo(() => logRows(shown.messages, shown.rejected), [shown.messages, shown.rejected]);
  const real = grid.agents.filter(a => a.status !== "person");
  const select = (id: string) => {
    setSelected(id);
    if (!matchMedia(WIDE).matches) {
      setDrawer(true);
    }
  };
  const liveCount = real.filter(a => a.status === "live").length;
  return { ...view, reduce, rain, toggleRain, selected, select, drawer, setDrawer, rows, liveCount, agentCount: real.length };
}

/** The workspace view's state, as `useWorkspace` keeps it. */
export type WorkspaceState = ReturnType<typeof useWorkspace>;
