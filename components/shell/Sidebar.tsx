import Link from "@/components/Link";
import type { ReactNode } from "react";
import { Mark } from "@/brand/Logo";
import { localPlatform } from "@/client/local";
import type { Copy } from "@/components/copy";
import { Icon, NAV_ICONS } from "@/components/icons";
import { cn } from "@/lib/utils";
import { NewMenu } from "./NewMenu";
import type { NavKey } from "./nav";
import type { Found } from "./search";
import { SearchField } from "./SearchField";
import { SIDE_CURRENT, SIDE_LIST, SIDE_ROW } from "./side";
import { SideLists as Lists } from "./SideLists";

export type { SideGroups, SideItem } from "./SideLists";

/** What the side bar lists: the sessions and chats waiting on the person, the rest by when they last moved (newest first), and where New → Session goes. */
export type { SideLists } from "./side-lists";
import type { SideLists } from "./side-lists";

/** Where the person is, so the side bar marks it: the page's place and address. */
export type SideHere = { nav?: NavKey; href?: string };

/** The places that list what the person has: Tasks (#453, only where the hub has them), Stations, Agents and Workspaces, each a calm page. */
const PLACES: { key: "tasks" | "stations" | "agents" | "workspaces"; href: string; also: NavKey[] }[] = [
  { key: "tasks", href: "/tasks", also: [] },
  { key: "stations", href: "/sessions", also: [] },
  { key: "agents", href: "/agents", also: [] },
  { key: "workspaces", href: "/workspaces", also: ["overview"] },
];

/** The places, as rows with their icons; the one the page belongs to is marked. */
function Places({ t, here, tasks }: { t: Copy; here: SideHere; tasks: boolean }) {
  return (
    <ul className={SIDE_LIST}>
      {PLACES.filter(p => tasks || p.key !== "tasks").map(p => {
        const current = !here.href && !!here.nav && (here.nav === p.key || p.also.includes(here.nav));
        return (
          <li key={p.key}>
            <Link href={p.href} aria-current={current ? "page" : undefined} className={cn(SIDE_ROW, current && SIDE_CURRENT)}>
              <Icon icon={NAV_ICONS[p.key]} className="self-center! transform-none! text-muted-foreground" />
              {t.nav[p.key]}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** New's words: its three choices and what each makes. */
function newWords(t: Copy) {
  const s = t.shell;
  return {
    label: s.newMenu,
    message: s.newMessage,
    messageHint: s.newMessageHint,
    session: s.newSession,
    sessionHint: s.newSessionHint,
    agent: s.newAgent,
    agentHint: s.newAgentHint,
  };
}

/** The recent list's words. */
function recentWords(t: Copy) {
  const s = t.shell;
  return {
    needsYou: s.needsYouSection,
    pinned: s.pinnedSection,
    working: s.workingSection,
    idle: s.idleSection,
    stopped: s.stoppedSection,
    chats: s.chatsSection,
    more: s.showMore,
    less: s.showLess,
    pin: s.pin,
    unpin: s.unpin,
    waits: s.tagWaits,
    terminal: s.inTerminal,
    local: s.onThisMac[localPlatform() ?? "macos"],
    unsaved: s.tagUnsaved,
  };
}

/** The search results' words. */
function resultWords(t: Copy) {
  const s = t.shell;
  return {
    sessions: s.searchSessions,
    messages: s.searchMessages,
    all: s.searchAll,
    nothing: s.searchNothing,
    searching: s.searching,
    results: s.searchResults,
  };
}

/** Each session state in words, for a found session. */
const statesOf = (t: Copy): Record<string, string> => ({
  ...Object.fromEntries(
    Object.entries(t.sessions)
      .filter(([k]) => k.startsWith("state_"))
      .map(([k, v]) => [k.slice("state_".length), String(v)]),
  ),
  archived: t.sessions.archiveFilter,
});

type SidebarProps = {
  t: Copy;
  here: SideHere;
  lists: SideLists;
  top: ReactNode;
  foot: ReactNode;
  search: (q: string) => Promise<Found>;
  /** Whether the hub has tasks, so Tasks is one of the places. */
  tasks?: boolean;
};

/**
 * The side bar (ADR 0059), as in the Claude and ChatGPT apps: the mark and the notifications (`top`); New and Search; the places
 * (Stations, Agents, Workspaces); what they pinned, their sessions by state and their chats; their account at the
 * bottom (`foot`). A desktop shows it beside the page, a phone in a drawer. Its colour fills the edges it stands at, its rows keep the safe areas free.
 */
export function Sidebar({ t, here, lists, top, foot, search, tasks = false }: SidebarProps) {
  const s = t.shell;
  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar pt-(--safe-top) pl-(--safe-left) text-sidebar-foreground">
      <div data-tauri-drag-region className="window-top flex items-center justify-between gap-2 py-3 pr-2 pl-4 max-nav:pr-12">
        <Link href="/" aria-label={s.home} className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.01em] max-nav:text-[22px]">
          <Mark className="h-5 w-auto max-nav:h-6" />
          <span aria-hidden="true" className="window-brand">
            {s.brand}
          </span>
        </Link>
        {top}
      </div>
      <div className="grid gap-px px-2 pb-px">
        <NewMenu t={newWords(t)} sessionHref={lists.newSession} className={SIDE_ROW} />
      </div>
      <SearchField
        label={s.search}
        placeholder={s.searchPlaceholder}
        shortcut={s.searchKey}
        className={SIDE_ROW}
        search={search}
        states={statesOf(t)}
        words={resultWords(t)}
      >
        <nav aria-label={s.navigation} className="min-h-0 flex-1 overflow-y-auto pb-3">
          <Places t={t} here={here} tasks={tasks} />
          <Lists groups={lists.groups} here={here.href} words={recentWords(t)} />
        </nav>
      </SearchField>
      <div className="flex items-center gap-1 border-t border-border px-2 pt-2 pb-[max(0.5rem,var(--safe-bottom))] max-nav:pb-[max(1.25rem,var(--safe-bottom))]">
        {foot}
      </div>
    </div>
  );
}
