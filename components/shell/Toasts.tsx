// Short toasts for what an action did (ADR 0053): bottom right, a few seconds (a failure longer), closable, announced to screen readers
// (Radix Toast). They replace the banner above the page; what they say stays in the notification center, so leaving loses nothing.
import { Toast } from "radix-ui";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { ACTION_ICONS, Icon, TONE_ICONS } from "@/components/icons";
import { cn } from "@/lib/utils";

/** Says how an action went, as a toast: `ok` false for a failure. */
export type Say = (ok: boolean, text: string) => void;

const SAY = createContext<Say>(() => {});

/** The toast of the page's shell, for a client component that acts. */
export const useToast = (): Say => useContext(SAY);

type Item = { id: number; ok: boolean; text: string };

/** At most this many toasts at once; an older one goes. */
const MOST = 4;

/** One toast: its tone's icon and word, its text, and a close button. */
function OneToast({ item, close, closeLabel }: { item: Item; close: () => void; closeLabel: string }) {
  return (
    <Toast.Root
      duration={item.ok ? 6000 : 12000}
      onOpenChange={open => !open && close()}
      data-testid="toast"
      data-ok={item.ok}
      className={cn(
        "flex items-baseline gap-2.5 rounded-md border px-3.5 py-2.5 text-sm shadow-raised data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[swipe=end]:animate-out",
        item.ok ? "border-border bg-popover text-popover-foreground" : "border-destructive/40 bg-destructive-soft text-destructive",
      )}
    >
      <Icon icon={item.ok ? TONE_ICONS.done : TONE_ICONS.failed} className={item.ok ? "text-success" : undefined} />
      <Toast.Description className="min-w-0 flex-1 break-words">{item.text}</Toast.Description>
      <Toast.Close aria-label={closeLabel} className="cursor-pointer rounded-sm text-muted-foreground hover:text-foreground">
        <Icon icon={ACTION_ICONS.close} />
      </Toast.Close>
    </Toast.Root>
  );
}

/** Holds the shell's toasts and gives its pages `useToast()`. */
export function Toasts({ closeLabel, label, children }: { closeLabel: string; label: string; children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const next = useRef(0);
  const say = useCallback<Say>((ok, text) => {
    next.current += 1;
    const id = next.current;
    setItems(xs => [...xs.slice(-(MOST - 1)), { id, ok, text }]);
  }, []);
  return (
    <SAY value={say}>
      <Toast.Provider swipeDirection="right" label={label}>
        {children}
        {items.map(item => (
          <OneToast key={item.id} item={item} closeLabel={closeLabel} close={() => setItems(xs => xs.filter(x => x.id !== item.id))} />
        ))}
        <Toast.Viewport className="fixed right-[calc(1rem+var(--safe-right))] bottom-[calc(1rem+var(--safe-bottom)+var(--app-covered))] z-[60] m-0 grid w-96 max-w-[calc(100vw-2rem)] list-none gap-2 p-0 outline-none" />
      </Toast.Provider>
    </SAY>
  );
}
