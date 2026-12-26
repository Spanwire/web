import { createContext, useContext, useState, type ReactNode } from "react";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

const CLOSE = createContext<() => void>(() => {});

/** Closes the FormDialog around a form, for a form that is done once it has made its thing (New workspace). */
export const useCloseDialog = () => useContext(CLOSE);

/**
 * A page's action that makes something (New agent, New workspace): a button that opens its form in a dialog rather than keeping a form
 * open above the list. `open` opens it from the start, after the side bar's New (`?new=…`), and follows the address while the page is
 * shown; `onOpenChange` hears every open and close, however it came, so the page can take the `?new=…` back out of the address.
 */
export function FormDialog({
  label,
  open: initial = false,
  onOpenChange,
  children,
}: {
  label: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(initial);
  // The address can bring `?new=…` while the page is shown (the empty state's way in): when it does, the dialog opens with it.
  const [asked, setAsked] = useState(initial);
  if (initial !== asked) {
    setAsked(initial);
    if (initial) {
      setOpen(true);
    }
  }
  const change = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };
  return (
    <>
      <Button type="button" size="sm" variant="secondary" onClick={() => change(true)}>
        <Icon icon={ACTION_ICONS.add} />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={change}>
        <DialogContent aria-describedby={undefined} className="sm:max-w-[560px]">
          <DialogTitle>{label}</DialogTitle>
          <CLOSE.Provider value={() => change(false)}>{children}</CLOSE.Provider>
        </DialogContent>
      </Dialog>
    </>
  );
}
