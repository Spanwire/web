import { type ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Panels: the card fill with a hairline border, 8px corners, no shadow. */
function Card({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card" className={cn("flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 text-card-foreground", className)} {...props} />;
}

/** The top of a card: its title and description, stacked. */
function CardHeader({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card-header" className={cn("grid gap-1", className)} {...props} />;
}

/** A card's title, as a second-level heading. */
function CardTitle({ className, children, ...props }: ComponentProps<"h2">) {
  return (
    <h2 data-slot="card-title" className={cn("text-[0.9375rem] leading-6 font-semibold tracking-[-0.01em]", className)} {...props}>
      {children}
    </h2>
  );
}

/** The muted line under a card's title. */
function CardDescription({ className, ...props }: ComponentProps<"p">) {
  return <p data-slot="card-description" className={cn("text-sm text-muted-foreground", className)} {...props} />;
}

/** The body of a card, in a grid with even gaps. */
function CardContent({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn("grid gap-3", className)} {...props} />;
}

/** The bottom row of a card, above a hairline: its actions, aligned on the baseline. */
function CardFooter({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card-footer" className={cn("flex flex-wrap items-baseline gap-2 border-t border-border pt-4", className)} {...props} />;
}

export { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter };
