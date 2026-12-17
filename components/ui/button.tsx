import { createElement, type ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

// The Conversation look's buttons (ADR 0059): pills in the UI font, primary near-black on light (near-white on dark), secondary a grey
// fill, destructive red text. Text and icon share a baseline (conventions: icons), so the button is sized by padding, not a fixed height.
const BUTTON_VARIANTS = cva(
  "inline-flex shrink-0 cursor-pointer items-baseline justify-center gap-1.5 rounded-full border text-[14px] font-medium whitespace-nowrap transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none",
  {
    variants: {
      variant: {
        default: "border-primary bg-primary text-primary-foreground hover:border-primary-hover hover:bg-primary-hover",
        secondary: "border-transparent bg-secondary text-secondary-foreground hover:bg-muted",
        outline: "border-border bg-card text-foreground hover:bg-muted",
        ghost: "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
        destructive: "border-border bg-transparent text-destructive hover:bg-destructive-soft",
        link: "border-transparent px-0 text-foreground underline underline-offset-4 hover:text-primary",
      },
      size: {
        default: "px-4 py-1.5 leading-5",
        sm: "px-3 py-1 text-[13px] leading-5",
        lg: "px-5 py-2.5 text-[15px] leading-5",
        icon: "size-9 items-center p-0 [&_svg]:transform-none [&_svg]:self-center",
        "icon-sm": "size-8 items-center p-0 [&_svg]:transform-none [&_svg]:self-center",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

/** A button in the Conversation look (a pill), by variant and size; `asChild` puts the look on the child element, such as a link. */
function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: ComponentProps<"button"> & VariantProps<typeof BUTTON_VARIANTS> & { asChild?: boolean }) {
  // The element: a button, or with asChild the one child, which takes the button's props (Radix's Slot).
  const element = asChild ? Slot.Root : "button";
  const own = {
    "data-slot": "button",
    "data-variant": variant,
    "data-size": size,
    className: cn(BUTTON_VARIANTS({ variant, size, className })),
    ...props,
  };
  return createElement(element, own);
}

export { Button, BUTTON_VARIANTS as buttonVariants };
