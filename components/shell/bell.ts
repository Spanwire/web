// The bell's state (ADR 0053): live through /api/live/notifications, and its opening, which marks what it shows read (at once on the
// page, then at the hub) and remembers which were unread, so they keep their mark while it is open.
import { useCallback, useEffect, useState } from "react";
import { call, follow } from "@/client/hub";
import type { BellState } from "@/client/types";

/** What the bell shows and does. */
export type Bell = {
  state: BellState;
  open: boolean;
  setOpen: (open: boolean) => void;
  wasUnread: Set<number>;
  onOpenChange: (open: boolean) => void;
};

/** Marks what the bell shows read: at once on the page, then at the hub. */
export function markRead(state: BellState, unread: number, setState: (next: (s: BellState) => BellState) => void) {
  const newest = state.recent[0]?.id;
  if (!unread || !newest) {
    return;
  }
  setState(s => ({ unread: Math.max(0, s.unread - unread), recent: s.recent.map(n => ({ ...n, read: true })) }));
  call("markNotificationsRead", { body: { upTo: newest } }).catch(() => undefined);
}

/** The bell, following the person's notifications. */
export function useBell(): Bell {
  const [state, setState] = useState<BellState>({ unread: 0, recent: [] });
  const [open, setOpen] = useState(false);
  const [wasUnread, setWasUnread] = useState<Set<number>>(new Set());
  useEffect(() => follow("/api/live/notifications", { notifications: setState }), []);
  const onOpenChange = useCallback(
    (next: boolean) => {
      setOpen(next);
      if (!next) {
        return;
      }
      const unread = state.recent.filter(n => !n.read).map(n => n.id);
      setWasUnread(new Set(unread));
      markRead(state, unread.length, setState);
    },
    [state],
  );
  return { state, open, setOpen, wasUnread, onOpenChange };
}
