// The right column of a Grid page (ADR 0048): the inspector of the selected row from 1180px, a drawer below that. Selection lives in the
// address (?id=), so closing the drawer goes back to the page without it. A stacked column (the Messages page's writing form) is never a
// drawer: below 1180px it simply follows the page.
import { useRouter } from "@/client/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { INSPECTOR_SHEET } from "./side";

const WIDE = "(min-width: 73.75rem)";
const subscribe = (change: () => void) => {
  const m = matchMedia(WIDE);
  m.addEventListener("change", change);
  return () => m.removeEventListener("change", change);
};

/** The right column of a Grid page, or below 1180px its drawer (or, stacked, a section after the page). */
export function InspectorFrame({
  children,
  open,
  closeHref,
  title,
  closeLabel,
  stack = false,
}: {
  children: ReactNode;
  /** Whether a row is selected: on narrow screens the drawer opens then. */
  open: boolean;
  closeHref: string;
  title: string;
  closeLabel: string;
  stack?: boolean;
}) {
  const router = useRouter();
  // The server can't know the width: it draws the column, and a narrow browser opens the drawer once it has measured.
  const wide = useSyncExternalStore(
    subscribe,
    () => matchMedia(WIDE).matches,
    () => true,
  );
  return (
    <>
      <aside
        aria-label={title}
        className={cn(
          "min-h-0 overflow-auto border-border bg-card p-4 pb-[calc(1rem+var(--safe-bottom))]",
          stack ? "block border-t wide:border-t-0 wide:border-l" : "hidden border-l wide:block",
        )}
      >
        {children}
      </aside>
      {!stack && (
        <Sheet open={open && !wide} onOpenChange={o => !o && router.push(closeHref)}>
          <SheetContent side="right" closeLabel={closeLabel} className={INSPECTOR_SHEET}>
            <SheetTitle className="sr-only">{title}</SheetTitle>
            {children}
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}
