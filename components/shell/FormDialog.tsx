import { createContext, useContext, useState, type ReactNode } from "react";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

const CLOSE = createContext<() => void>(() => {});

/** Closes the FormDialog around a form, for a form that is done once it has made its thing (New workspace). */
export const useCloseDialog = () => useContext(CLOSE);

/**
 * A page's action that makes something (New agent, New workspace): a button that opens its form in a dialog rather than keeping a form
 * open above the list. `open` opens it from the start, after the side bar's New (`?new=…`).
 */
export function FormDialog({ label, open: initial = false, children }: { label: string; open?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initial);
  return (
    <>
      <Button type="button" size="sm" variant="secondary" onClick={() => setOpen(true)}>
        <Icon icon={ACTION_ICONS.add} />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined} className="sm:max-w-[560px]">
          <DialogTitle>{label}</DialogTitle>
          <CLOSE.Provider value={() => setOpen(false)}>{children}</CLOSE.Provider>
        </DialogContent>
      </Dialog>
    </>
  );
}
