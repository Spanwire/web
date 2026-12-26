import { IDLE_MINUTES } from "@/client/agent-order";
import type { Language } from "@/client/language";
import { copyFor } from "@/components/copy";
import { WorkspaceView } from "@/components/grid/WorkspaceView";
import { NAV_ICONS } from "@/components/icons";
import { Page } from "@/components/shell/AppShell";
import { NoWorkspaceCard } from "@/components/shell/NoWorkspaceCard";
import { AppShell } from "@/components/shell/Shell";
import { useHasTasks } from "@/components/shell/has-tasks";
import { ACTIVITY_MINUTES, useOverview } from "./overview";
import { WorkspaceTasks } from "./tasks/WorkspaceTasks";

/**
 * The overview (ADR 0048): one workspace as the Grid shows it, the one in ?workspace= or the person's first. Its key figures, the wire
 * graph and the message log stay live through /api/live/workspace; the inspector shows the selected agent. Where the hub has tasks, its
 * tasks are a view of their own (#459).
 */
export function OverviewView({ lang }: { lang: Language }) {
  const t = copyFor(lang);
  const o = useOverview(t);
  const hasTasks = useHasTasks();
  if (o.state === "reading") {
    return (
      <AppShell lang={lang} place={{ nav: "overview", here: t.nav.overview }}>
        {null}
      </AppShell>
    );
  }
  if (o.state === "none") {
    return (
      <AppShell lang={lang} place={{ nav: "overview", here: t.nav.overview }}>
        <Page title={t.nav.workspaces} icon={NAV_ICONS.workspaces} area>
          <NoWorkspaceCard t={t} />
        </Page>
      </AppShell>
    );
  }
  const { chosen, shown, actions } = o;
  const tasks = hasTasks ? { label: t.tasks.title, view: <WorkspaceTasks workspace={chosen.id} t={t.tasks} /> } : undefined;
  return (
    <AppShell lang={lang} place={{ nav: "overview", org: { name: chosen.org, href: "/organizations" }, here: chosen.name, workspaceId: chosen.id }}>
      <WorkspaceView key={chosen.id} {...shown} t={t.grid} actions={actions} activityMinutes={ACTIVITY_MINUTES} idleMinutes={IDLE_MINUTES} tasks={tasks} />
    </AppShell>
  );
}
