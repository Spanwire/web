import { cn } from "@/lib/utils";
import { usePathname, useSearchParams } from "@/client/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useShellCopy } from "./ShellCopy";
import { TOOL_BUTTON, TOOL_ICON } from "./tool";

/** Below this width the side bar is a drawer (ADR 0059); the shell's `nav` breakpoint. */
const PHONE = "(width < 47.5rem)";
/** How close to the left edge a swipe must start, and how far right it must go, to open the drawer. */
const EDGE = 24;
const SWIPE = 60;

const OPEN = createContext<() => void>(() => {});

/** Opens the drawer when a finger starts at the left edge and swipes right, as the side bars of phone apps open. */
function useEdgeSwipe(onSwipe: () => void) {
  useEffect(() => {
    let start: { x: number; y: number } | null = null;
    const down = (e: TouchEvent) => {
      const p = e.touches[0];
      start = p && p.clientX <= EDGE && window.matchMedia(PHONE).matches ? { x: p.clientX, y: p.clientY } : null;
    };
    const up = (e: TouchEvent) => {
      const p = e.changedTouches[0];
      if (start && p && p.clientX - start.x >= SWIPE && Math.abs(p.clientY - start.y) < SWIPE) {
        onSwipe();
      }
      start = null;
    };
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchend", up, { passive: true });
    return () => {
      window.removeEventListener("touchstart", down);
      window.removeEventListener("touchend", up);
    };
  }, [onSwipe]);
}

/**
 * The side bar on a phone (ADR 0059): a drawer from the left, as in the Claude and ChatGPT apps, opened by the menu button in a page's
 * header (DrawerButton) or a swipe from the left edge. Going to a page closes it.
 */
export function Drawer({ title, closeLabel, side, children }: { title: string; closeLabel: string; side: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const here = `${usePathname()}?${useSearchParams().toString()}`;
  const [seen, setSeen] = useState(here);
  if (seen !== here) {
    setSeen(here);
    setOpen(false);
  }
  useEdgeSwipe(() => setOpen(true));
  return (
    <OPEN.Provider value={() => setOpen(true)}>
      {children}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" closeLabel={closeLabel} className="gap-0 bg-sidebar p-0 nav:hidden" aria-describedby={undefined}>
          <SheetTitle className="sr-only">{title}</SheetTitle>
          {side}
        </SheetContent>
      </Sheet>
    </OPEN.Provider>
  );
}

/**
 * The menu button at the left of a page's header that opens the side bar on a phone; a desktop has the side bar beside the page. A
 * conversation draws it as a back chevron (`back`), as the Claude app does: it goes back to the list of conversations, the side bar (#284).
 */
export function DrawerButton({ back = false }: { back?: boolean }) {
  const open = useContext(OPEN);
  const { openSideBar: label } = useShellCopy();
  return (
    <button type="button" aria-label={label} onClick={open} className={cn(TOOL_BUTTON, "size-10 rounded-full border border-border nav:hidden")}>
      <Icon icon={back ? ACTION_ICONS.back : ACTION_ICONS.menu} className={TOOL_ICON} />
    </button>
  );
}
