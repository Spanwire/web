// The signed-in pages' frame: the shell (Shell.tsx, a client component over useShell.ts) and the page layouts inside it.
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { InspectorFrame } from "./InspectorFrame";
import { PageHeader } from "./PageHeader";

export { AppShell } from "./Shell";

/** What a page says it is for, under its header: one line in the muted colour, left out on a phone where space is short. */
function Intro({ text }: { text?: string }) {
  return text ? <p className="text-[12px] text-muted-foreground max-nav:hidden">{text}</p> : null;
}

type PageProps = {
  title: string;
  icon?: LucideIcon;
  intro?: string;
  actions?: ReactNode;
  children: ReactNode;
  /** One of the places (Stations, Agents, Workspaces): its header has a large title (PageHeader). */
  area?: boolean;
};

/** A plain page in the shell: its header (title and actions), what it is for, and its content, scrolling on its own. */
export function Page({ title, icon, intro, actions, children, area }: PageProps) {
  return (
    <main className="relative h-full overflow-auto">
      <PageHeader title={title} icon={icon} actions={actions} area={area} />
      <div className="mx-auto grid max-w-[1100px] gap-4 px-5 pt-4 pb-[calc(1rem+var(--safe-bottom))] max-nav:px-3">
        <Intro text={intro} />
        {children}
      </div>
    </main>
  );
}

/** What a Grid page shows: its heading, its table, and what its right column holds. */
export type WorkbenchProps = {
  title: string;
  icon?: LucideIcon;
  intro?: string;
  actions?: ReactNode;
  children: ReactNode;
  inspector: ReactNode;
  inspectorTitle: string;
  selected?: boolean;
  closeHref: string;
  closeLabel: string;
  stack?: boolean;
  /** One of the places (Stations, Agents, Workspaces): its header has a large title (PageHeader). */
  area?: boolean;
};

/**
 * A Grid page (ADR 0048): the full centre width for its table, and the right column for the selected row (or a form), as on the overview.
 * `selected` says whether a row is chosen; `closeHref` is the page without it.
 */
export function Workbench({
  title,
  icon,
  intro,
  actions,
  children,
  inspector,
  inspectorTitle,
  selected = false,
  closeHref,
  closeLabel,
  stack = false,
  area = false,
}: WorkbenchProps) {
  return (
    <div className="grid h-full min-h-0 overflow-auto wide:grid-cols-[minmax(0,1fr)_340px] wide:overflow-hidden">
      <main className="relative min-w-0 wide:min-h-0 wide:overflow-auto">
        <PageHeader title={title} icon={icon} actions={actions} area={area} />
        <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-4 px-5 pt-4 pb-[calc(1rem+var(--safe-bottom))] max-nav:px-3">
          <Intro text={intro} />
          {children}
        </div>
      </main>
      <InspectorFrame open={selected} closeHref={closeHref} title={inspectorTitle} closeLabel={closeLabel} stack={stack}>
        {inspector}
      </InspectorFrame>
    </div>
  );
}
