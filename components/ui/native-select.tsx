import { type ComponentProps } from "react";
import { ChevronDownIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { FIELD_CLASS } from "./input";

/** A native select (shadcn/ui's native-select): it posts with its form like any field, and phones show their own picker. */
function NativeSelect({ className, wrapperClassName, ...props }: ComponentProps<"select"> & { wrapperClassName?: string }) {
  return (
    <div className={cn("group/native-select relative w-full has-[select:disabled]:opacity-50", wrapperClassName)} data-slot="native-select-wrapper">
      <select data-slot="native-select" className={cn(FIELD_CLASS, "h-9 appearance-none pr-9", className)} {...props} />
      <ChevronDownIcon
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground select-none"
        aria-hidden="true"
        data-slot="native-select-icon"
      />
    </div>
  );
}

/** One option of a native select. */
function NativeSelectOption({ className, ...props }: ComponentProps<"option">) {
  return <option data-slot="native-select-option" className={cn("bg-popover text-popover-foreground", className)} {...props} />;
}

export { NativeSelect, NativeSelectOption };
