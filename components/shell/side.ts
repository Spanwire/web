// The side bar's rows, as in the Claude and ChatGPT apps (ADR 0059): rounded, the selected one on a soft fill; taller on a phone, where
// the side bar is a drawer and a row is for a finger.
/** A row: a place, New, Search, a session or a chat. */
export const SIDE_ROW =
  "flex min-h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[14px] text-sidebar-foreground hover:bg-muted max-nav:min-h-11 max-nav:text-[16px]";
/**
 * A list of rows, one column no wider than the side bar: a grid's own column grows to its longest row, so a long name would never be
 * cut short and what ends the row would be pushed past the side bar's edge (#369, #300).
 */
export const SIDE_LIST = "grid grid-cols-[minmax(0,1fr)] gap-px px-2";
/** The row of what is open. */
export const SIDE_CURRENT = "bg-primary-soft hover:bg-primary-soft";
/** A group's heading (Needs you, Pinned, Recents). */
export const SIDE_SECTION = "px-4.5 pt-4 pb-1 text-[13px] text-muted-foreground max-nav:text-[14px]";

/** The inspector as a sheet from the right: room for its close button on top, and the phone's clock, home indicator and rounded edge kept clear (#56). */
export const INSPECTOR_SHEET = "overflow-auto pt-[calc(3rem+var(--safe-top))] pr-[calc(1rem+var(--safe-right))] pb-[calc(1rem+var(--safe-bottom))] pl-4";
