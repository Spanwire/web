import { type ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** The control's edge is --input (3:1 against the page); focus draws the signal ring. */
export const FIELD_CLASS =
  "w-full min-w-0 rounded-xl border border-input bg-background px-3.5 py-2 text-sm text-foreground transition-colors outline-none placeholder:text-faint focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive";

/** A text field in the Grid look. */
function Input({ className, type, ...props }: ComponentProps<"input">) {
  return <input type={type} data-slot="input" className={cn(FIELD_CLASS, "h-9", className)} {...props} />;
}

export { Input };
