import { type ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { FIELD_CLASS } from "./input";

/** A multi-line text field in the Grid look that grows with its content. */
function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea data-slot="textarea" className={cn(FIELD_CLASS, "field-sizing-content min-h-16 py-2", className)} {...props} />;
}

export { Textarea };
