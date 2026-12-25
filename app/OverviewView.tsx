import Link from "@/components/Link";
import { IDLE_MINUTES } from "@/client/agent-order";
import type { Language } from "@/client/language";
import { copyFor, type Copy } from "@/components/copy";
import { WorkspaceView } from "@/components/grid/WorkspaceView";
import { ACTION_ICONS, Icon, NAV_ICONS } from "@/components/icons";
import { Page } from "@/components/shell/AppShell";
import { AppShell } from "@/components/shell/Shell";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { useHasTasks } from "@/components/shell/has-tasks";
import { ACTIVITY_MINUTES, useOverview } from "./overview";
import { WorkspaceTasks } from "./tasks/WorkspaceTasks";

/** A page with no workspace yet: what the Grid would show, and the way to make one. */
function NoWorkspace({ t }: { t: Copy }) {
  return (
    <Page title={t.nav.workspaces} icon={NAV_ICONS.workspaces} area>
      <Card className="max-w-2xl">
        <CardTitle>{t.grid.emptyTitle}</CardTitle>
        <CardDescription>{t.grid.emptyBody}</CardDescription>
        <div>
          <Button asChild>
            <Link href="/workspaces">
              <Icon icon={ACTION_ICONS.add} />
              {t.grid.makeWorkspace}
            </Link>
          </Button>
        </div>
      </Card>
    </Page>
  );
}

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
        <NoWorkspace t={t} />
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
