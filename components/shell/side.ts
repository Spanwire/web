// The side bar's rows, as in the Claude and ChatGPT apps (ADR 0059): rounded, the selected one on a soft fill; taller on a phone, where
// the side bar is a drawer and a row is for a finger.
/** A row: a place, New, Search, a session or a chat. */
export const SIDE_ROW =
  "flex min-h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[14px] text-sidebar-foreground hover:bg-muted max-nav:min-h-11 max-nav:text-[16px]";
/** The row of what is open. */
export const SIDE_CURRENT = "bg-primary-soft hover:bg-primary-soft";
/** A group's heading (Needs you, Pinned, Recents). */
export const SIDE_SECTION = "px-4.5 pt-4 pb-1 text-[13px] text-muted-foreground max-nav:text-[14px]";
