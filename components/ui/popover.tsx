import { type ComponentProps } from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

/** A popover (Radix): a panel that opens from its trigger and holds links and buttons, unlike a menu's items. */
function Popover({ ...props }: ComponentProps<typeof PopoverPrimitive.Root>) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

/** The element that opens the popover. */
function PopoverTrigger({ ...props }: ComponentProps<typeof PopoverPrimitive.Trigger>) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

/**
 * Where the first focus goes when the panel opens (#63): to the panel itself, not to the first
 * control inside it. Radix would focus the first tabbable candidate, and on a phone a focused
 * `<select>` opens its picker over the panel at once. Preventing the default stops that; the panel
 * takes the focus itself — focusable by its `tabIndex`, out of the tab order — while the focus
 * trap, Escape and the panel's name for screen readers stay as they are.
 */
function focusPanelOnOpen(event: Event) {
  event.preventDefault();
  (event.currentTarget as HTMLElement | null)?.focus({ preventScroll: true });
}

/** The popover's panel, at the end of the body, `sideOffset` pixels from its trigger. */
function PopoverContent({ className, align = "end", sideOffset = 4, ...props }: ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        tabIndex={-1}
        onOpenAutoFocus={focusPanelOnOpen}
        className={cn(
          "z-50 max-h-(--radix-popover-content-available-height) w-96 max-w-[calc(100vw-1rem)] origin-(--radix-popover-content-transform-origin) overflow-y-auto rounded-md border border-border bg-popover text-popover-foreground shadow-raised outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}

export { Popover, PopoverTrigger, PopoverContent, focusPanelOnOpen };
