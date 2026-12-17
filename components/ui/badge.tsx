import { createElement, type ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

// Status badges (brand design-system.md): a soft fill, the lamp colour as text, a 6px dot and always the word, so a status is never
// colour alone. `outline` is a neutral tag (a kind, a role).
const BADGE_VARIANTS = cva("inline-flex w-fit shrink-0 items-baseline gap-1.5 rounded-full px-2 py-px text-[12px] font-medium whitespace-nowrap", {
  variants: {
    variant: {
      success: "bg-success-soft text-success",
      warning: "bg-warning-soft text-warning",
      destructive: "bg-destructive-soft text-destructive",
      neutral: "bg-muted text-muted-foreground",
      outline: "border border-border text-muted-foreground",
    },
  },
  defaultVariants: { variant: "neutral" },
});

/** A short status or kind in a mono label, coloured by its variant; `asChild` puts the look on the child element instead. */
function Badge({
  className,
  variant,
  dot = false,
  asChild = false,
  children,
  ...props
}: ComponentProps<"span"> & VariantProps<typeof BADGE_VARIANTS> & { asChild?: boolean; dot?: boolean }) {
  // The element: a span, or with asChild the one child, which takes the badge's props (Radix's Slot).
  const element = asChild ? Slot.Root : "span";
  const own = { "data-slot": "badge", "data-variant": variant, className: cn(BADGE_VARIANTS({ variant }), className), ...props };
  return createElement(element, own, dot && <span aria-hidden="true" className="icon-middle size-1.5 shrink-0 rounded-full bg-current" />, children);
}

export { Badge, BADGE_VARIANTS as badgeVariants };
