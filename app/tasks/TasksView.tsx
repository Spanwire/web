import { useDates } from "next-app-kit-ui";
import { useRouter } from "@/client/navigation";
import Link from "@/components/Link";
import type { Language } from "@/client/language";
import type { SessionView, Task, Workspace } from "@/client/types";
import { copyFor } from "@/components/copy";
import { NAV_ICONS } from "@/components/icons";
import { Page } from "@/components/shell/AppShell";
import { AppShell } from "@/components/shell/Shell";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { GROUPS, grouped, type Group, type TasksCopy } from "./board";
import { NewTask } from "./NewTask";
import { finishFor } from "./actions";
import { mayFinish, useWho, type Who } from "./who";
import { TaskCard } from "./TaskCard";
import { useTasks, type WorkspaceTasks } from "./tasks";

/** The workspace the board shows, as a choice while the person has more than one. */
function WorkspacePicker({ workspaces, shown, t }: { workspaces: Workspace[]; shown?: Workspace; t: TasksCopy }) {
  const router = useRouter();
  if (workspaces.length < 2 || !shown) {
    return null;
  }
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor="tasks-workspace" className="text-sm">
        {t.workspace}
      </Label>
      <NativeSelect id="tasks-workspace" value={shown.id} onChange={e => router.push(`/tasks?workspace=${encodeURIComponent(e.target.value)}`)}>
        {workspaces.map(w => (
          <NativeSelectOption key={w.id} value={w.id}>
            {w.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

type ColumnProps = { group: Group; tasks: Task[]; sessions: SessionView[]; who: Who | null; t: TasksCopy; when: (at: string) => string };

/** One group of the board as a list; empty, it says so. */
function Column({ group, tasks, sessions, who, t, when }: ColumnProps) {
  const h = `tasks-${group}`;
  return (
    <section aria-labelledby={h} className="grid content-start gap-2" data-testid={`group-${group}`}>
      <h2 id={h} className="flex items-baseline gap-2 text-[0.9375rem] font-semibold">
        {t.groups[group]}
        <span className="rounded-full bg-muted px-2 text-label font-medium text-muted-foreground tabular-nums">{tasks.length}</span>
      </h2>
      {tasks.length ? (
        <ul className="grid gap-2">
          {tasks.map(x => (
            <TaskCard key={x.id} task={x} sessions={sessions} finish={mayFinish(x, who) ? finishFor(t) : undefined} t={t} when={when} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t.emptyGroup[group]}</p>
      )}
    </section>
  );
}

/** The board: Waiting, In progress and Finished side by side, stacked on a phone. */
function Board({ tasks, more, sessions, t }: { tasks: Task[]; more: boolean; sessions: SessionView[]; t: TasksCopy }) {
  const when = useDates("short");
  const who = useWho();
  const g = grouped(tasks);
  if (!tasks.length) {
    return <p className="text-sm text-muted-foreground">{t.emptyBoard}</p>;
  }
  return (
    <div className="grid gap-3">
      <section aria-label={t.board} className="grid items-start gap-5 md:grid-cols-3">
        {GROUPS.map(group => (
          <Column key={group} group={group} tasks={g[group]} sessions={sessions} who={who} t={t} when={when} />
        ))}
      </section>
      {more && <p className="text-xs text-muted-foreground">{t.more}</p>}
    </div>
  );
}

/** A short message in place of the board, for a state the person can't act on here. */
function Note({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

/** Why there is no board yet: tasks unknown or unreachable, no workspace, or still connecting; null once it can be shown. */
export function NoBoard({ s, t }: { s: Pick<ReturnType<typeof useTasks>, "available" | "workspaces">; t: TasksCopy }) {
  if (s.available === false) {
    return <Note>{t.unavailable}</Note>;
  }
  if (s.available === null || s.workspaces === null) {
    return (
      <p role="alert" className="text-sm text-muted-foreground">
        {t.unreachable}
      </p>
    );
  }
  if (s.workspaces?.length === 0) {
    return (
      <Note>
        {t.noWorkspace}{" "}
        <Link href="/workspaces" className="font-medium text-primary underline-offset-4 hover:underline">
          {t.makeWorkspace}
        </Link>
      </Note>
    );
  }
  return null;
}

/** One workspace's board: adding a task, a lost connection, and the three groups; the Tasks page and the workspace's page show it. */
export function WorkspaceBoard({ s, disabled, t }: { s: WorkspaceTasks; disabled: boolean; t: TasksCopy }) {
  return (
    <>
      <NewTask t={t} add={s.add} stations={s.stations} agents={s.agents} disabled={disabled} />
      {s.lost && (
        <p role="alert" className="rounded-2xl border border-border bg-card p-4 text-sm">
          {t.lost}
        </p>
      )}
      {s.board ? (
        <Board tasks={s.board.tasks} more={s.board.more} sessions={s.sessions} t={t} />
      ) : (
        <output className="text-sm text-muted-foreground">{t.connecting}</output>
      )}
    </>
  );
}

/** The page under the shell, where the toasts are. */
function TasksBody({ t }: { t: TasksCopy }) {
  const s = useTasks();
  const none = NoBoard({ s, t });
  if (none) {
    return none;
  }
  return (
    <>
      <div className="flex justify-end empty:hidden">
        <WorkspacePicker workspaces={s.workspaces ?? []} shown={s.workspace} t={t} />
      </div>
      <WorkspaceBoard s={s} disabled={!s.workspace} t={t} />
    </>
  );
}

/**
 * The task board (#453, Spanwire ADR 0090): say what should be done, and see each task wait, be worked on and finish, live. Made for
 * someone who never opens a terminal (Spanwire's values): one field first, the rest folded away. What it shows is useTasks'.
 */
export function TasksView({ lang }: { lang: Language }) {
  const t = copyFor(lang).tasks;
  return (
    <AppShell lang={lang} place={{ nav: "tasks", here: t.title }}>
      <Page title={t.title} icon={NAV_ICONS.tasks} intro={t.intro} area>
        <TasksBody t={t} />
      </Page>
    </AppShell>
  );
}
