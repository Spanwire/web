// The router hooks the pages use (#316), over TanStack Router: the names and shapes the pages had under Next.js, so a page reads its
// address and moves between pages the same way in the browser and in the app.
import { notFound, useRouter as useRouterOf, useRouterState } from "@tanstack/react-router";
import { useMemo } from "react";
import { CHANGED } from "./hub";

export { notFound };

/** Moves to another address; `refresh` reads again what was read once per page, as after a change. */
export function useRouter() {
  const router = useRouterOf();
  return useMemo(
    () => ({
      push: (href: string) => router.history.push(href),
      replace: (href: string) => router.history.replace(href),
      refresh: () => window.dispatchEvent(new Event(CHANGED)),
    }),
    [router],
  );
}

/** The address's path, without the query. */
export function usePathname(): string {
  return useRouterState({
    select: s => s.location.pathname,
  });
}

/** The address's query, as the browser writes it. */
export function useSearchParams(): URLSearchParams {
  const search = useRouterState({
    select: s => s.location.searchStr,
  });
  return useMemo(() => new URLSearchParams(search), [search]);
}
