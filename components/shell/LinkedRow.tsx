// A table row that opens its own link when clicked anywhere (#236). A stretched link (`::after` inside a `relative` <tr>) escaped the row
// in older WebKit, so in Safari one row's overlay covered the whole table; this forwards the click to the row's link instead.
import type { ComponentProps, MouseEvent } from "react";
import { TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/** Clicks the row's link unless the click was on something of its own (a link, a button, a field). */
function openRowLink(e: MouseEvent<HTMLTableRowElement>) {
  if ((e.target as HTMLElement).closest("a, button, input, select, textarea, label")) {
    return;
  }
  e.currentTarget.querySelector<HTMLAnchorElement>("a[data-row-link]")?.click();
}

/** A table row whose link (RowLink) opens on a click anywhere in the row, its name underlined while hovered. */
export function LinkedRow({ className, ...props }: ComponentProps<typeof TableRow>) {
  return <TableRow className={cn("group cursor-pointer", className)} onClick={openRowLink} {...props} />;
}
