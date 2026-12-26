import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { DrawerButton } from "./Drawer";

/**
 * A page's header (ADR 0059), as the Claude and ChatGPT apps draw it: on a phone the menu button that opens the side bar; the title; the
 * page's views (`extra`) and its actions on the right. A place's page (`area`: Stations, Agents, Workspaces) has a large title, as
 * Claude's Projects; any other page (a station, a session, a chat) the plain title of what is open. It stays put while the page scrolls.
 * A conversation (`back`, a session's page, #284) draws the menu button as a back chevron, as the Claude app does; it opens the side bar
 * all the same, so the side bar is in reach on every page, and it keeps its header to one row, a long title cut short (#56).
 */
export function PageHeader({
  title,
  actions,
  extra,
  back = false,
  area = false,
}: {
  title: string;
  /** The page's own address when it differs; kept so callers may still name it. */
  href?: string;
  /** Kept so callers may still name an icon; the header shows none. */
  icon?: LucideIcon;
  actions?: ReactNode;
  extra?: ReactNode;
  /** Draws the menu button as a back chevron (a conversation). */
  back?: boolean;
  area?: boolean;
}) {
  return (
    <header
      data-tauri-drag-region
      className={cn(
        "window-bar sticky top-0 z-10 flex min-h-14 shrink-0 items-center gap-x-3 gap-y-2 bg-background/95 px-5 py-2.5 backdrop-blur max-nav:px-3",
        !back && "flex-wrap",
      )}
    >
      <DrawerButton back={back} />
      <h1
        className={cn("min-w-0", area ? "text-[24px] leading-tight font-semibold tracking-[-0.015em] nav:text-[28px]" : "truncate text-[15px] font-semibold")}
      >
        {title}
      </h1>
      {extra && <div className="flex min-w-0 items-center gap-1.5">{extra}</div>}
      {actions && <div className={cn("ml-auto flex items-center gap-1.5", back ? "shrink-0" : "flex-wrap")}>{actions}</div>}
    </header>
  );
}
