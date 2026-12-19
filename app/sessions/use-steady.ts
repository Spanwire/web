// A list whose rows can move under the pointer: when a held request is settled elsewhere (Touch ID, another window), the next one moves up
// where the person is about to click. A click that soon after the list changed is not taken as an answer to the row now under it.
import { useCallback, useLayoutEffect, useRef } from "react";

/** How long after the list changed a click is ignored, in milliseconds: longer than a click that was already on its way. */
export const STEADY_MS = 700;

/** Whether a list that changed at `changedAt` has held still long enough by `now` for a click on it to be meant. */
export const isSteady = (changedAt: number, now: number) => now - changedAt >= STEADY_MS;

/** For a list named by `key` (its rows' ids): a check whether it has held still since it last changed, or since it appeared. */
export function useSteady(key: string): () => boolean {
  const changedAt = useRef(0);
  useLayoutEffect(() => {
    changedAt.current = Date.now();
  }, [key]);
  return useCallback(() => isSteady(changedAt.current, Date.now()), []);
}
