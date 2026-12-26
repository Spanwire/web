// The workspace view (the Grid mock-up, ADR 0048): the title with its live count and the view tabs, the key figures, the wire graph over
// the glyph rain, the live message log, and the inspector for the selected agent (a column from 1180px, a drawer below). It starts from
// the server's read and stays live through /api/live/workspace, which sends the whole view again whenever a message is sent here.
import { useMemo, type ReactNode } from "react";
import type { WorkspaceGrid, WorkspaceMember } from "@/client/types";
import { INSPECTOR_SHEET } from "@/components/shell/side";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Inspector, type InspectorActions, type OwnAgent } from "./Inspector";
import { MessageLog } from "./MessageLog";
import { useWorkspace, type WorkspaceState } from "./workspace-state";
import { graphCopy, KeyFigures, LogPanel, logCopy, Stage, ViewHeader, type GridCopy } from "./WorkspaceParts";
import { AgentsTable, MembersTable } from "./WorkspaceTables";

export type { GridCopy, OwnAgent };

/** What the overview page hands the view: the server's read, the person's own agents, the workspace's members, and the actions. */
export type WorkspaceViewProps = {
  initial: WorkspaceGrid;
  t: GridCopy;
  own: OwnAgent[];
  members: WorkspaceMember[];
  stations: { online: number; total: number };
  actions: InspectorActions;
  activityMinutes: number;
  /** How long an agent counts as live after its last call (the legend says it). */
  idleMinutes: number;
  /** The workspace's tasks as a view of its own (#459): its name and what it shows; absent where the hub has no tasks. */
  tasks?: { label: string; view: ReactNode };
};

/** One workspace as the Grid shows it, live. */
export function WorkspaceView(props: WorkspaceViewProps) {
  const { initial, t, members } = props;
  const v = useWorkspace(initial);
  const header = { id: v.grid.workspace.id, name: v.grid.workspace.name, onRain: v.toggleRain, onDetails: () => v.setDrawer(true), tasks: props.tasks?.label };
  return (
    <div className="grid h-full min-h-0 wide:grid-cols-[minmax(0,1fr)_320px]">
      <Tabs defaultValue="graph" className="h-full min-h-0 gap-0">
        <main className="flex h-full min-h-0 flex-col overflow-auto bg-card pb-(--safe-bottom)">
          <ViewHeader {...header} rain={v.reduce ? null : v.rain} t={t} />
          <GraphTab v={v} stations={props.stations} idleMinutes={props.idleMinutes} t={t} />
          <OtherTab value="agents">
            <AgentsTable agents={v.grid.agents} selected={v.selected} onSelect={v.select} t={t} />
          </OtherTab>
          <OtherTab value="messages">
            <div className="rounded-2xl border border-border bg-card">
              <MessageLog rows={v.rows} fresh={v.fresh} reduce={v.reduce} t={logCopy(t)} />
            </div>
          </OtherTab>
          <OtherTab value="members">
            <MembersTable members={members} t={t} />
          </OtherTab>
          {props.tasks && <OtherTab value="tasks">{props.tasks.view}</OtherTab>}
        </main>
      </Tabs>
      <InspectorColumn v={v} {...props} />
    </div>
  );
}

/** The graph tab: the key figures, the stage and the live log. */
function GraphTab({ v, stations, idleMinutes, t }: { v: WorkspaceState; stations: WorkspaceViewProps["stations"]; idleMinutes: number; t: GridCopy }) {
  const { grid, selected, select, incoming, reduce } = v;
  const drawn = { agents: grid.agents, wires: grid.wires, selected, onSelect: select, incoming, reduce, workspace: grid.workspace.name, t: graphCopy(t) };
  const graph = grid.agents.length ? drawn : null;
  return (
    <TabsContent value="graph" className="flex min-h-0 flex-1 flex-col max-nav:flex-none">
      <KeyFigures grid={grid} liveCount={v.liveCount} agentCount={v.agentCount} stations={stations} t={t} />
      <Stage graph={graph} rain={v.rain && !reduce} idleMinutes={idleMinutes} t={t} />
      <LogPanel rows={v.rows} fresh={v.fresh} reduce={reduce} lastDay={grid.lastDay} live={v.live} paused={v.paused} onPause={v.togglePause} t={t} />
    </TabsContent>
  );
}

function OtherTab({ value, children }: { value: string; children: ReactNode }) {
  return (
    <TabsContent value={value} className="px-5 py-3.5 max-nav:px-3">
      {children}
    </TabsContent>
  );
}

/** The inspector for the selected agent: the right column from 1180px, a drawer below. */
function InspectorColumn({ v, own, actions, activityMinutes, t }: WorkspaceViewProps & { v: WorkspaceState }) {
  const ownBy = useMemo(() => new Map(own.map(o => [o.id, o])), [own]);
  const { grid } = v;
  const chosen = grid.agents.find(a => a.id === v.selected) ?? null;
  const ws = { workspace: grid.workspace.name, workspaceId: grid.workspace.id, org: grid.workspace.org };
  const inspector = (
    <Inspector agent={chosen} {...ws} own={chosen ? (ownBy.get(chosen.id) ?? null) : null} actions={actions} activityMinutes={activityMinutes} t={t} />
  );
  return (
    <>
      <aside
        aria-label={t.detailsTitle}
        className="hidden min-h-0 overflow-auto border-l border-border bg-card p-4 pb-[calc(1rem+var(--safe-bottom))] wide:block"
      >
        {inspector}
      </aside>
      <Sheet open={v.drawer} onOpenChange={v.setDrawer}>
        <SheetContent side="right" closeLabel={t.close} className={INSPECTOR_SHEET}>
          <SheetTitle className="sr-only">{t.detailsTitle}</SheetTitle>
          {inspector}
        </SheetContent>
      </Sheet>
    </>
  );
}
