// The Sessions page's table of all sessions: search, the state filter, selecting, stopping, archiving and removing, and one row per session
// with what it offers: Stop while a process runs, Wake while it isn't working, Archive and Remove once it is stopped (#337).
import Link from "@/components/Link";
import type { SessionView, StationView, WorkspaceChoices } from "@/client/types";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon, ITEM_ICONS } from "@/components/icons";
import { RowMenu } from "@/components/RowMenu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { SessionsCopy } from "./copy";
import { PrList } from "./PrList";
import { actionsOf, BADGE, CARD, LINKED, sessionKey, taskLineOf, timerOf, workOf } from "./session-text";
import { SearchAndFilter, type Counts, type SessionsFilter } from "./SessionsFilterBar";

export type { SessionsFilter } from "./SessionsFilterBar";
import { useArchive } from "./useArchive";
import { useDismiss } from "./useDismiss";
import { useRemoteControl } from "./useRemoteControl";
import { useTakeOver } from "./TakeOver";
import { AgentLine, useRowWorkspaces, type Picker } from "./Workspaces";
import { agentText, entryOf } from "./coding-agents";

/** The selected sessions, by key, with their setter. */
type Selection = { selected: Set<string>; setSelected: (s: Set<string>) => void };

/** What a row's buttons open: the stop, wake and remove dialogs. */
type RowActions = { onStop: (x: SessionView[]) => void; onWake: (x: SessionView) => void; onRemove: (x: SessionView) => void };

type TableProps = {
  shown: SessionView[];
  now: number;
  t: SessionsCopy;
  view: SessionsFilter;
  /** The workspaces the person reaches, for the Workspaces… picker (#286). */
  choices: WorkspaceChoices["workspaces"];
  /** The sessions' stations, for what each one's agent takes (#443): no Remote Control where its entry says so. */
  stations: StationView[];
} & RowActions &
  Selection;

/** What the selection bar does: the stop dialog for the running ones; archiving, or the remove dialog for, the stopped ones. */
type ManyActions = { onRemoveMany: (x: SessionView[]) => void; onArchiveMany: (x: SessionView[]) => void };
type BarProps = Selection & ManyActions & { sessions: SessionView[]; onStop: (x: SessionView[]) => void; t: SessionsCopy };

/**
 * The bar over the table while sessions are selected: how many, stop the running ones, archive the stopped ones (the default, #337) or
 * remove them for good, clear the selection.
 */
function SelectionBar({ selected, setSelected, sessions, onStop, onRemoveMany, onArchiveMany, t }: BarProps) {
  const picked = sessions.filter(x => selected.has(sessionKey(x)));
  const running = picked.filter(x => !x.stopped);
  const stopped = picked.filter(x => x.stopped);
  const archivable = stopped.filter(x => !x.archived);
  return (
    <section
      aria-label={t.selectedSessions}
      className="flex flex-wrap items-baseline gap-3 rounded-t-lg border-b border-border bg-primary-soft px-4 py-2 text-sm"
    >
      <strong>{fill(t.selected, { n: selected.size })}</strong>
      <Button type="button" variant="destructive" size="sm" disabled={running.length === 0} onClick={() => onStop(running)}>
        {t.stopSelected}
      </Button>
      <Button type="button" size="sm" disabled={archivable.length === 0} onClick={() => onArchiveMany(archivable)}>
        {t.archiveSelected}
      </Button>
      <Button type="button" variant="destructive" size="sm" disabled={stopped.length === 0} onClick={() => onRemoveMany(stopped)}>
        {t.removeSelected}
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
        {t.clearSelection}
      </Button>
    </section>
  );
}

/** The table's head: select all shown, the state column that sorts, and the other columns. */
function SessionsHead({ shown, selected, setSelected, view, t }: Pick<TableProps, "shown" | "selected" | "setSelected" | "view" | "t">) {
  return (
    <TableHeader>
      <TableRow>
        <TableHead className="w-10 pl-4">
          <Checkbox
            aria-label={t.selectAll}
            checked={shown.length > 0 && shown.every(x => selected.has(sessionKey(x)))}
            onCheckedChange={c => setSelected(c === true ? new Set(shown.map(sessionKey)) : new Set())}
          />
        </TableHead>
        <TableHead aria-sort={view.descending ? "descending" : "ascending"}>
          <button type="button" onClick={() => view.setDescending(d => !d)} className="inline-flex cursor-pointer items-baseline gap-1 font-medium">
            {t.colState}
            <Icon icon={view.descending ? ACTION_ICONS.sortUp : ACTION_ICONS.sortDown} />
          </button>
        </TableHead>
        <TableHead>{t.colSession}</TableHead>
        <TableHead>{t.colWorkingOn}</TableHead>
        <TableHead>{t.colFor}</TableHead>
        <TableHead>
          <span className="sr-only">{t.colActions}</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

/** The checkbox that selects one session. */
function SelectCell({ x, selected, setSelected, t }: { x: SessionView; t: SessionsCopy } & Selection) {
  const key = sessionKey(x);
  function toggle(c: boolean | "indeterminate") {
    const next = new Set(selected);
    if (c === true) {
      next.add(key);
    } else {
      next.delete(key);
    }
    setSelected(next);
  }
  return (
    <TableCell className="w-10 pl-4 max-nav:order-0 max-nav:w-auto max-nav:pl-0">
      <Checkbox aria-label={fill(t.selectSession, { name: x.name })} checked={selected.has(key)} onCheckedChange={toggle} />
    </TableCell>
  );
}

/** What the session works on: its first request, then its work and pull requests. */
function WorkCell({ x, t }: { x: SessionView; t: SessionsCopy }) {
  const work = workOf(x, t);
  return (
    <TableCell className="max-nav:order-3 max-nav:basis-full">
      <span className="line-clamp-2 break-words" title={x.firstRequest ?? undefined}>
        {x.firstRequest ?? <span className="text-muted-foreground">{t.noFirstRequest}</span>}
      </span>
      {x.activity && x.stationOnline && !x.stopped && (
        <small className="block truncate text-label text-foreground/80" title={x.activity} data-testid="session-activity">
          {x.activity}
        </small>
      )}
      {work && <small className="block truncate tabular-nums text-label text-muted-foreground">{work}</small>}
      <PrList x={x} t={t} />
    </TableCell>
  );
}

/** The link that opens the session on claude.ai. */
function OpenLink({ x, t }: { x: SessionView; t: SessionsCopy }) {
  return (
    <Button asChild variant="ghost" size="icon-sm">
      <a href={x.remoteUrl!} target="_blank" rel="noreferrer" aria-label={fill(t.openLabel, { name: x.name })} title={t.open}>
        <Icon icon={ACTION_ICONS.external} />
      </a>
    </Button>
  );
}

/** The row's actions: open the session's remote view, and in its ⋯ menu wake, stop or remove it, as far as its state allows. */
function ActionsCell({
  x,
  t,
  picker,
  stations,
  onStop,
  onWake,
  onRemove,
}: { x: SessionView; t: SessionsCopy; picker: Picker; stations: StationView[] } & RowActions) {
  const can = actionsOf(x);
  const off = !x.stationOnline;
  const dismissAction = useDismiss(x, t);
  const archiveAction = useArchive(x, t, stations.find(s => s.id === x.stationId)?.host?.workingCopies === "clean");
  const remoteControl = useRemoteControl(x, t, entryOf(stations, x.stationId, x.codingAgent.id)?.remoteControl === false ? null : undefined);
  const takeOver = useTakeOver(x, t);
  return (
    <TableCell className="text-right max-nav:order-5 max-nav:ml-auto">
      <span className="inline-flex items-center justify-end gap-1">
        {x.remoteUrl && <OpenLink x={x} t={t} />}
        <RowMenu
          label={fill(t.moreFor, { name: x.name })}
          actions={[
            dismissAction,
            takeOver.action,
            remoteControl,
            picker.action,
            can.wake && { label: t.wake, icon: ACTION_ICONS.resume, disabled: off, onSelect: () => onWake(x) },
            can.stop && { label: t.stop, icon: ACTION_ICONS.stop, disabled: off, danger: true, onSelect: () => onStop([x]) },
            archiveAction,
            can.remove && { label: t.remove, icon: ACTION_ICONS.delete, disabled: off, danger: true, onSelect: () => onRemove(x) },
          ]}
        />
        {takeOver.dialog}
        {picker.dialog}
      </span>
    </TableCell>
  );
}

/** A session's name: a driven session's links to its page (#222). */
function SessionName({ x, t }: { x: SessionView; t: SessionsCopy }) {
  const name = x.label;
  if (x.kind !== "driven") {
    return (
      <span className="flex min-w-0 items-center gap-1.5 font-medium" title={t.inTerminal}>
        <Icon icon={ITEM_ICONS.session} className="self-center! transform-none! text-faint" />
        <span className="truncate">{name}</span>
        <span className="sr-only">{t.inTerminal}</span>
      </span>
    );
  }
  return (
    <Link
      href={`/sessions/${encodeURIComponent(x.stationId)}/${encodeURIComponent(x.sessionId)}`}
      className="block truncate font-medium hover:underline"
      aria-label={fill(t.openSession, { name })}
      data-testid="session-link"
    >
      {name}
    </Link>
  );
}

/** One session's row: selection, state, name and station, its work, its timer and its buttons. */
function SessionRow({ x, now, t, choices, stations, onStop, onWake, onRemove, ...selection }: { x: SessionView } & Omit<TableProps, "shown" | "view">) {
  const { places, picker } = useRowWorkspaces(x, choices, t);
  const task = x.task && taskLineOf(x.task, t);
  return (
    <TableRow id={`session-${x.sessionId}`} data-short={x.shortId ?? undefined} data-state={x.state} data-testid="session" className={LINKED}>
      <SelectCell x={x} t={t} {...selection} />
      <TableCell className="max-nav:order-2">
        <Badge variant={BADGE[x.state]} dot>
          {t[`state_${x.state}`]}
        </Badge>
        {x.dismissed && <small className="ml-1.5 text-label text-faint">{t.dismissedNote}</small>}
        {x.archived && <small className="ml-1.5 text-label text-faint">{t.archivedNote}</small>}
      </TableCell>
      <TableCell className="max-nav:order-1 max-nav:flex-1">
        <SessionName x={x} t={t} />
        <small className="block truncate text-label text-muted-foreground">
          {x.name && x.label !== x.name ? `${x.name} · ` : ""}
          {x.station}
          {x.agent && <AgentLine agent={x.agent} places={places} t={t} />}
        </small>
        <small className="block truncate text-label text-muted-foreground" title={agentText(x.codingAgent, x.model, t)} data-testid="session-agent">
          {agentText(x.codingAgent, x.model, t)}
        </small>
        {x.startedBy && (
          <small className="block truncate text-label text-muted-foreground" data-testid="session-starter">
            {fill(t.startedByAgent, { name: x.startedBy.name })}
          </small>
        )}
        {task && (
          <small className="block truncate text-label text-muted-foreground" data-testid="session-task">
            <Link href={task.href} className="hover:underline">
              {task.text}
            </Link>
          </small>
        )}
      </TableCell>
      <WorkCell x={x} t={t} />
      <TableCell className="text-muted-foreground max-nav:order-4 max-nav:basis-full max-nav:text-label">{timerOf(x, now, t)}</TableCell>
      <ActionsCell x={x} t={t} picker={picker} stations={stations} onStop={onStop} onWake={onWake} onRemove={onRemove} />
    </TableRow>
  );
}

/** The table of the sessions the filter leaves. */
function SessionsRows({ shown, view, ...rest }: TableProps) {
  return (
    <Table className="md:table-fixed">
      {/* One set of widths for every sessions table (the station's tab and the area's page): the work takes what is left. */}
      <colgroup className="max-md:hidden">
        <col className="w-10" />
        <col className="w-[124px]" />
        <col className="w-[180px]" />
        <col />
        <col className="w-[130px]" />
        <col className="w-[92px]" />
      </colgroup>
      <SessionsHead shown={shown} view={view} selected={rest.selected} setSelected={rest.setSelected} t={rest.t} />
      <TableBody>
        {shown.map(x => (
          <SessionRow key={sessionKey(x)} x={x} {...rest} />
        ))}
      </TableBody>
    </Table>
  );
}

/** What the card shows: that there are no sessions, that none match, or the table. */
function SessionsBody({ total, ...p }: TableProps & { total: number }) {
  const { t, view } = p;
  if (total === 0) {
    return (
      <div className="grid max-w-3xl gap-2 p-6">
        <h2 className="text-[0.9375rem] font-semibold">{t.emptySessionsTitle}</h2>
        <p className="text-sm text-muted-foreground">{t.emptySessionsBody}</p>
      </div>
    );
  }
  if (p.shown.length === 0) {
    const showAll = () => {
      view.setFilter("all");
      view.setQuery("");
    };
    return (
      <p className="flex flex-wrap items-baseline gap-3 px-4 py-6 text-sm text-muted-foreground">
        <span>{t.noMatch}</span>
        <Button type="button" variant="secondary" onClick={showAll}>
          {t.showAll}
        </Button>
      </p>
    );
  }
  return <SessionsRows {...p} />;
}

/** The section of all sessions: search and filter, the selection bar, the table and its footer. */
export function AllSessions(p: TableProps & ManyActions & { sessions: SessionView[]; counts: Counts; live: boolean }) {
  const { sessions, counts, live, t, view, onRemoveMany, onArchiveMany, ...table } = p;
  const many = { onRemoveMany, onArchiveMany };
  return (
    <section aria-label={t.allSessions} className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <SearchAndFilter view={view} counts={counts} total={sessions.length - counts.archived} t={t} />
      <div className={CARD}>
        {table.selected.size > 0 && (
          <SelectionBar selected={table.selected} setSelected={table.setSelected} sessions={sessions} onStop={table.onStop} {...many} t={t} />
        )}
        <SessionsBody {...table} view={view} t={t} total={sessions.length} />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-data text-muted-foreground">
          <span>
            {fill(t.footShowing, { n: table.shown.length, total: sessions.length })}
            {live ? ` · ${t.live}` : ""}
          </span>
          <span>{view.descending ? t.sortedReverse : t.sortedBy}</span>
        </div>
      </div>
    </section>
  );
}
