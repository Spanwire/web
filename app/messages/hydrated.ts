// Whether the page has hydrated: the chat's fields are disabled before, so nothing typed into the server's HTML is lost when React takes over.
import { useSyncExternalStore } from "react";

const never = () => () => {};

/** True in the browser once React runs the page, false in the server's HTML. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
}
