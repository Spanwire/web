import { type ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Tables: data in 12.5px, the header on the muted fill in mono labels, rows divided by the grid hairline. */
function Table({ className, children, stack = true, ...props }: ComponentProps<"table"> & { stack?: boolean }) {
  return (
    <div data-slot="table-container" className="relative w-full overflow-x-auto">
      <table data-slot="table" data-stack={stack || undefined} className={cn("w-full caption-bottom border-collapse text-[14px]", className)} {...props}>
        {children}
      </table>
    </div>
  );
}

/** The table's header rows, over a hairline. */
function TableHeader({ className, ...props }: ComponentProps<"thead">) {
  return <thead data-slot="table-header" className={cn("border-b border-border", className)} {...props} />;
}

/** The table's body rows. */
function TableBody({ className, ...props }: ComponentProps<"tbody">) {
  return <tbody data-slot="table-body" className={cn("[&_tr:last-child]:border-0", className)} {...props} />;
}

/** One row, divided from the next by the grid hairline and lit while hovered or selected. */
function TableRow({ className, ...props }: ComponentProps<"tr">) {
  return (
    <tr data-slot="table-row" className={cn("border-b border-grid transition-colors hover:bg-muted/60 data-[state=selected]:bg-muted", className)} {...props} />
  );
}

/** A column header cell, in the mono label style. */
function TableHead({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn("px-4 py-2.5 text-left align-middle text-[13px] font-medium whitespace-nowrap text-muted-foreground", className)}
      {...props}
    />
  );
}

/** A data cell. */
function TableCell({ className, ...props }: ComponentProps<"td">) {
  return <td data-slot="table-cell" className={cn("px-4 py-3 align-middle", className)} {...props} />;
}

/** The table's caption, under it. */
function TableCaption({ className, ...props }: ComponentProps<"caption">) {
  return <caption data-slot="table-caption" className={cn("mt-3 text-sm text-muted-foreground", className)} {...props} />;
}

export { Table, TableHeader, TableBody, TableHead, TableRow, TableCell, TableCaption };
