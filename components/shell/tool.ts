/**
 * An icon button in the side bar's head or a page's header (ADR 0059): one size, no border, a grey fill on hover; a count is a small badge
 * on the icon's corner (TOOL_BADGE).
 */
export const TOOL_BUTTON =
  "relative grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-[state=open]:bg-muted data-[state=open]:text-foreground";

/** The count on an icon button's corner. */
export const TOOL_BADGE =
  "absolute -top-0.5 -right-0.5 min-w-4 rounded-full bg-primary px-1 text-center tabular-nums text-[10px] leading-4 text-primary-foreground";

/** An icon in an icon button: centred in it, not on a line of text. */
export const TOOL_ICON = "size-[18px] self-center! transform-none!";
