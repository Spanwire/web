// The sign-in and consent pages' views from the hub (#316): what the kit's page shows, read from /api/view/<kind> with the page's own query,
// or on to where the kit sends a person who needs no form.
import { useEffect, useState } from "react";
import { request } from "@/client/hub";

/** Which page: the sign-in form, or an OAuth client's consent. */
export type ViewKind = "sign-in" | "consent";

/** What the hub answers: the view to show, or where to go instead. */
export type Shown<V> = { view: V } | { redirect: string };

/** The view for the page with this query (`?…`, as location.search gives it). */
export async function readView<V>(kind: ViewKind, search: string): Promise<Shown<V>> {
  const r = await request("GET", `/api/view/${kind}${search}`);
  return r.body as Shown<V>;
}

/** The page's view, null until read; a redirect leaves the page. */
export function useAccountView<V>(kind: ViewKind): V | null {
  const [view, setView] = useState<V | null>(null);
  useEffect(() => {
    let live = true;
    void readView<V>(kind, window.location.search).then(shown => {
      if (!live) {
        return;
      }
      if ("redirect" in shown) {
        window.location.replace(shown.redirect);
        return;
      }
      setView(shown.view);
    });
    return () => {
      live = false;
    };
  }, [kind]);
  return view;
}
