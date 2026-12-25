// The pieces of the workspace view (WorkspaceView.tsx): its header with the view tabs, the key figures, the stage with the wire graph over
// the glyph rain, and the live log.
import Link from "@/components/Link";
import type { WorkspaceGrid } from "@/client/types";
import type { Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon, NAV_ICONS } from "@/components/icons";
import { PageHeader } from "@/components/shell/PageHeader";
import { Button } from "@/components/ui/button";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { GlyphRain } from "./GlyphRain";
import { GraphLegend } from "./GraphLegend";
import { MessageLog, type LogCopy, type LogRow } from "./MessageLog";
import type { LiveState } from "./workspace-state";
import { WireGraph, type GraphCopy } from "./WireGraph";

/** The workspace view's strings. */
export type GridCopy = Copy["grid"];

const LABEL = "text-[12px] text-faint";

type HeaderProps = { id: string; name: string; rain: boolean | null; onRain: () => void; onDetails: () => void; tasks?: string; t: GridCopy };

/**
 * The workspace's header (ADR 0059): its name, the view switcher beside it, and the rain and details buttons as its actions (no rain switch
 * under reduced motion). How many agents are live is the first key figure; what needs the person is in the side bar's Needs you. A Tasks
 * view (#459) is there only with `tasks`, its name, where the hub has tasks.
 */
export function ViewHeader({ id, name, rain, onRain, onDetails, tasks, t }: HeaderProps) {
  return (
    <PageHeader
      title={name}
      href={`/?workspace=${id}`}
      icon={NAV_ICONS.workspaces}
      extra={
        <TabsList aria-label={t.tabsLabel}>
          <TabsTrigger value="graph">{t.tabGraph}</TabsTrigger>
          <TabsTrigger value="agents">{t.tabAgents}</TabsTrigger>
          <TabsTrigger value="messages">{t.tabMessages}</TabsTrigger>
          <TabsTrigger value="members">{t.tabMembers}</TabsTrigger>
          {tasks && <TabsTrigger value="tasks">{tasks}</TabsTrigger>}
        </TabsList>
      }
      actions={<ViewButtons rain={rain} onRain={onRain} onDetails={onDetails} t={t} />}
    />
  );
}

function ViewButtons({ rain, onRain, onDetails, t }: { rain: boolean | null; onRain: () => void; onDetails: () => void; t: GridCopy }) {
  return (
    <div className="flex items-baseline gap-1.5">
      {rain !== null && (
        <Button
          variant="secondary"
          size="sm"
          aria-pressed={rain}
          title={t.rainLabel}
          onClick={onRain}
          className="aria-pressed:border-primary aria-pressed:text-foreground"
        >
          <Icon icon={ACTION_ICONS.rain} />
          <span className="max-nav:sr-only">{t.rain}</span>
        </Button>
      )}
      <Button variant="secondary" size="sm" className="wide:hidden" onClick={onDetails}>
        <Icon icon={ACTION_ICONS.details} />
        <span className="max-nav:sr-only">{t.details}</span>
      </Button>
    </div>
  );
}

type Figure = { key: string; label: string; value: number; of?: number; tone?: string };
type Stations = { online: number; total: number };

/** The rejected figure; left out when the grid has no count of rejections. */
function rejectedFigure(rejected: number | null, t: GridCopy): Figure[] {
  if (rejected === null) {
    return [];
  }
  const tone = rejected ? "text-destructive" : "";
  return [{ key: "rejected", label: t.figRejected, value: rejected, tone }];
}

function figuresOf(grid: WorkspaceGrid, liveCount: number, agentCount: number, stations: Stations, t: GridCopy): Figure[] {
  const waitingTone = grid.waiting ? "text-warning" : "";
  return [
    { key: "live", label: t.figLive, value: liveCount, of: agentCount },
    { key: "rate", label: t.figRate, value: grid.lastMinute },
    { key: "waiting", label: t.figWaiting, value: grid.waiting, tone: waitingTone },
    { key: "delivered", label: t.figDelivered, value: grid.delivered },
    ...rejectedFigure(grid.rejectedLastDay, t),
    { key: "stations", label: t.figStations, value: stations.online, of: stations.total },
  ];
}

type FiguresProps = { grid: WorkspaceGrid; liveCount: number; agentCount: number; stations: Stations; t: GridCopy };

/** The key figures: live agents, messages in the last minute, waiting (not delivered yet), delivered and not read, refused in the last day (for admins), stations online. */
export function KeyFigures({ grid, liveCount, agentCount, stations, t }: FiguresProps) {
  return (
    <dl
      aria-label={t.figures}
      className="mx-5 mt-3.5 grid auto-cols-fr grid-flow-col rounded-2xl border border-border bg-card max-wide:grid-flow-row max-wide:grid-cols-3 max-nav:mx-3 max-wide:[&>div:nth-child(n+4)]:hidden"
    >
      {figuresOf(grid, liveCount, agentCount, stations, t).map(f => (
        <div key={f.key} className="flex flex-col-reverse border-l border-border px-3.5 py-2.5 first:border-l-0">
          <dt className={LABEL}>{f.label}</dt>
          <dd className={cn("tabular-nums text-[1.625rem] leading-[1.15] font-medium tracking-[-0.02em]", f.tone)}>
            {f.value}
            {f.of !== undefined && <small className="ml-1 text-sm font-normal text-faint">{fill(t.figOf, { n: f.of })}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

type StageProps = { graph: Parameters<typeof WireGraph>[0] | null; rain: boolean; idleMinutes: number; t: GridCopy };

/** The stage: the wire graph over the glyph rain, or the way to a first agent when there is none, and the legend. */
export function Stage({ graph, rain, idleMinutes, t }: StageProps) {
  return (
    <div className="relative mx-5 mt-3.5 min-h-[300px] flex-1 overflow-hidden rounded-2xl border border-border bg-card max-nav:mx-3 max-nav:h-[340px] max-nav:flex-none">
      <GlyphRain on={rain} />
      {graph ? <WireGraph {...graph} /> : <NoAgents t={t} />}
      <GraphLegend t={t} idleMinutes={idleMinutes} />
    </div>
  );
}

function NoAgents({ t }: { t: GridCopy }) {
  return (
    <div className="relative grid h-full place-content-center gap-2 p-6 text-center">
      <h2 className="font-semibold">{t.noAgentsTitle}</h2>
      <p className="max-w-md text-sm text-muted-foreground">{t.noAgentsBody}</p>
      <div>
        <Button asChild size="sm">
          <Link href="/agents">
            <Icon icon={ACTION_ICONS.add} />
            {t.makeAgent}
          </Link>
        </Button>
      </div>
    </div>
  );
}

/** The graph's strings, with each status in words. */
export function graphCopy(t: GridCopy): GraphCopy {
  const status = { live: t.status_live, idle: t.status_idle, offline: t.status_offline, person: t.status_person };
  return { graphLabel: t.graphLabel, agentLabel: t.agentLabel, otherCompany: t.otherCompany, waitingN: t.waitingN, status };
}

/** The log's strings. */
export function logCopy(t: GridCopy): LogCopy {
  const { logLabel, routeTo, delivered, read, waiting, rejected, rejectedReason, noMessages, colTime, colRoute, colText, colState } = t;
  return { logLabel, routeTo, delivered, read, waiting, rejected, rejectedReason, noMessages, colTime, colRoute, colText, colState };
}

type LogPanelProps = {
  rows: LogRow[];
  fresh: Set<string>;
  reduce: boolean;
  lastDay: number;
  live: LiveState;
  paused: boolean;
  onPause: () => void;
  t: GridCopy;
};

/** The live log under the graph: its header with the stream's state and the pause button, then the rows. */
export function LogPanel({ rows, fresh, reduce, lastDay, live, paused, onPause, t }: LogPanelProps) {
  return (
    <section
      aria-labelledby="log-title"
      className="mx-5 mt-3.5 mb-4 flex h-[34%] min-h-[200px] flex-col rounded-2xl border border-border bg-card max-nav:mx-3 max-nav:h-auto"
    >
      <div className="flex flex-wrap items-baseline gap-2.5 border-b border-border px-3 py-2">
        <h2 id="log-title" className="text-data font-semibold">
          {t.logTitle}
        </h2>
        <span className="tabular-nums text-label text-faint">{fill(t.logLastDay, { n: lastDay })}</span>
        <output className="tabular-nums text-label text-faint">{{ live: t.live, lost: t.lost, connecting: t.connecting }[live]}</output>
        <Button variant="secondary" size="sm" className="ml-auto" aria-pressed={paused} onClick={onPause}>
          <Icon icon={paused ? ACTION_ICONS.resume : ACTION_ICONS.pause} />
          {paused ? t.resume : t.pause}
        </Button>
      </div>
      {paused && <p className="border-b border-grid px-3 py-1.5 tabular-nums text-label text-warning">{t.paused}</p>}
      <div className="min-h-0 flex-1 overflow-auto max-nav:max-h-[360px]">
        <MessageLog rows={rows} fresh={fresh} reduce={reduce} t={logCopy(t)} />
      </div>
    </section>
  );
}
