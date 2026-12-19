import Link from "@/components/Link";
import { type ReactNode, useState } from "react";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon, ITEM_ICONS } from "@/components/icons";
import { cn } from "@/lib/utils";
import { togglePin, usePins } from "./pins";
import { SIDE_CURRENT, SIDE_ROW, SIDE_SECTION } from "./side";

/**
 * A row of the side bar's lists: a session (with its state) or a chat with an agent (unread or not). `mark` is what it shows at the end:
 * waits (amber), unsaved work (red), working (a spinner) or unread (a dot); the state is always also in words for screen readers.
 */
export type SideItem = {
  href: string;
  name: string;
  kind: "session" | "chat";
  mark?: "waits" | "unsaved" | "working" | "unread";
  /** The state in words, for screen readers and the row's title. */
  label?: string;
  /** A session that runs in a terminal (or with --bg), not in Spanwire yet: marked with the terminal icon (#253). */
  terminal?: boolean;
  /** A session of this machine's stations, read only from its door, that the hub doesn't have (#366). */
  local?: boolean;
};

/** The side bar's groups: sessions by state, then the chats. */
export type SideGroups = { needsYou: SideItem[]; working: SideItem[]; idle: SideItem[]; stopped: SideItem[]; chats: SideItem[] };

/** The lists' words: the search, the groups' headings, Show more and less, pinning, and the tags. */
export type RecentWords = {
  needsYou: string;
  pinned: string;
  working: string;
  idle: string;
  stopped: string;
  chats: string;
  more: string;
  less: string;
  pin: string;
  unpin: string;
  waits: string;
  terminal: string;
  local: string;
  unsaved: string;
};

/** How many rows of a long group show before Show more. */
const FIRST = 8;

/** The end of a row: what state it is in, as a tag, a spinner or a dot. */
function Mark({ item, words }: { item: SideItem; words: RecentWords }) {
  if (item.mark === "waits" || item.mark === "unsaved") {
    const tone = item.mark === "waits" ? "bg-warning-soft text-warning" : "bg-destructive-soft text-destructive";
    return (
      <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 text-[12px] whitespace-nowrap", tone)}>
        <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
        {words[item.mark]}
      </span>
    );
  }
  if (item.mark === "working") {
    return <span aria-hidden="true" className="size-4 shrink-0 animate-spin rounded-full border-2 border-border border-t-success motion-reduce:animate-none" />;
  }
  if (item.mark === "unread") {
    return <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-ring" />;
  }
  return null;
}

type RowProps = { item: SideItem; current: boolean; pinned: boolean; pins: string[]; words: RecentWords };

/** One row: the link to the session or chat, its mark, and (on hover or focus) the pin button. */
function Row({ item, current, pinned, pins, words }: RowProps) {
  return (
    <li className="group/row relative">
      <Link
        href={item.href}
        // A session's page asks its station for the history when it renders; prefetching every row would ask for all of them.
        aria-current={current ? "page" : undefined}
        title={[item.name, item.label, item.local && words.local, item.terminal && words.terminal].filter(Boolean).join(" · ")}
        className={cn(SIDE_ROW, "pr-9", current && SIDE_CURRENT)}
      >
        {item.kind === "chat" && <Icon icon={ITEM_ICONS.chat} className="self-center! transform-none! text-muted-foreground" />}
        {item.terminal && <Icon icon={ITEM_ICONS.session} className="self-center! transform-none! text-faint" />}
        <span className="min-w-0 flex-1 truncate">{item.name}</span>
        {item.label && <span className="sr-only">{item.label}</span>}
        {item.local && (
          <span className="shrink-0 text-label text-faint" data-testid="local-mark">
            {words.local}
          </span>
        )}
        {item.terminal && <span className="sr-only">{words.terminal}</span>}
        <Mark item={item} words={words} />
      </Link>
      <button
        type="button"
        aria-label={fill(pinned ? words.unpin : words.pin, { name: item.name })}
        onClick={() => togglePin(item.href, pins)}
        className="absolute top-1/2 right-1 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted-foreground opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100 hover:bg-secondary hover:text-foreground focus-visible:opacity-100 max-nav:hidden"
      >
        <Icon icon={pinned ? ACTION_ICONS.unpin : ACTION_ICONS.pin} className="self-center! transform-none!" />
      </button>
    </li>
  );
}

type GroupProps = { label: string; list: SideItem[]; row: (x: SideItem) => ReactNode; folded?: boolean; words: RecentWords };

/** One group: its heading, which folds and unfolds a folded group, and its rows, the first eight before Show more. */
function Group({ label, list, row, folded, words }: GroupProps) {
  const [shut, setShut] = useState(!!folded);
  const [all, setAll] = useState(false);
  const closed = shut;
  const shown = all ? list : list.slice(0, FIRST);
  return (
    <section>
      {folded ? (
        <h2 className={SIDE_SECTION}>
          <button type="button" aria-expanded={!closed} onClick={() => setShut(!shut)} className="flex w-full items-center gap-1.5 hover:text-foreground">
            <Icon icon={closed ? ACTION_ICONS.expand : ACTION_ICONS.collapse} className="self-center! transform-none!" />
            {label}
            <span className="ml-auto tabular-nums">{list.length}</span>
          </button>
        </h2>
      ) : (
        <h2 className={SIDE_SECTION}>{label}</h2>
      )}
      {/* One column no wider than the side bar: a grid's own column grows to its longest row, which a name cut short then isn't. */}
      {!closed && <ul className="grid grid-cols-[minmax(0,1fr)] gap-px px-2">{shown.map(row)}</ul>}
      {!closed && list.length > FIRST && (
        <div className="px-2">
          <button type="button" onClick={() => setAll(!all)} className={cn(SIDE_ROW, "text-muted-foreground")}>
            {all ? words.less : words.more}
          </button>
        </div>
      )}
    </section>
  );
}

type Props = { groups: SideGroups; here?: string; words: RecentWords };

/**
 * The side bar's lists (ADR 0059): what the person pinned, then their sessions by state (Needs you, Working, and
 * Idle and Stopped folded) and their chats. A pinned row shows under Pinned only; the pins are kept in this browser.
 */
export function SideLists({ groups, here, words }: Props) {
  const pins = usePins();
  const everything = Object.values(groups).flat();
  const pinned = pins.map(href => everything.find(x => x.href === href)).filter((x): x is SideItem => !!x);
  const keep = (list: SideItem[]) => list.filter(x => !pins.includes(x.href));
  const row = (x: SideItem) => <Row key={x.href} item={x} current={x.href === here} pinned={pins.includes(x.href)} pins={pins} words={words} />;
  const shown = [
    { label: words.pinned, list: pinned },
    { label: words.needsYou, list: keep(groups.needsYou) },
    { label: words.working, list: keep(groups.working) },
    { label: words.idle, list: keep(groups.idle), folded: true },
    { label: words.stopped, list: keep(groups.stopped), folded: true },
    { label: words.chats, list: keep(groups.chats) },
  ].filter(g => g.list.length > 0);
  return (
    <>
      {shown.map(g => (
        <Group key={g.label} {...g} row={row} words={words} />
      ))}
    </>
  );
}
