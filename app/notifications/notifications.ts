// The Notifications page's hook (ADR 0053, #316): every notification of the person, narrowed by what the address asks for, a page at a
// time, and what can narrow them, from the hub; marking all read reads the page again.
import { useSearchParams } from "@/client/navigation";
import { useCallback, useEffect, useState } from "react";
import { call } from "@/client/hub";
import type { ListNotificationFiltersOk, ListNotificationsOk, ListNotificationsQuery } from "@/client/hub-types";

/** The page's address: its filters, each as text. */
export type Query = { station?: string; session?: string; agent?: string; kind?: string; q?: string; unread?: string; before?: string };

const PAGE_SIZE = 50;

/** The filter the address asks for, each value checked: a bad id is left out; the hub refuses a kind it doesn't know. */
export function filterOf(q: Query): ListNotificationsQuery {
  const before = Number(q.before);
  return {
    ...(q.station && { station: q.station }),
    ...(q.session && { session: q.session }),
    ...(q.agent && { agent: q.agent }),
    ...(q.kind && { kind: q.kind as ListNotificationsQuery["kind"] }),
    ...(q.q?.trim() && { query: q.q.trim().slice(0, 200) }),
    ...(q.unread === "1" && { unread: true }),
    ...(Number.isInteger(before) && before > 0 && { before }),
    limit: PAGE_SIZE,
  };
}

/** The page's address with the same filters, from `before` back (from the newest without it). */
export function pageHref(q: Query, before?: number): string {
  const kept = Object.entries(q).filter(([k, x]) => k !== "before" && x) as [string, string][];
  return `/notifications?${new URLSearchParams([...kept, ...(before ? [["before", String(before)]] : [])])}`;
}

const NOTHING: ListNotificationsOk = { notifications: [], unread: 0, more: false };
const NO_FACETS: ListNotificationFiltersOk = { stations: [], sessions: [], agents: [], kinds: [] };

/** What the page shows for its address, and marking everything read. */
export function useNotifications() {
  const params = useSearchParams();
  const q = Object.fromEntries(params.entries()) as Query;
  const key = params.toString();
  const [found, setFound] = useState<ListNotificationsOk>(NOTHING);
  const [facets, setFacets] = useState<ListNotificationFiltersOk>(NO_FACETS);
  const read = useCallback(async () => {
    const r = await call("listNotifications", { query: filterOf(Object.fromEntries(new URLSearchParams(key).entries())) });
    setFound(r.ok ? r.value : NOTHING);
  }, [key]);
  useEffect(() => {
    let live = true;
    void call("listNotifications", { query: filterOf(Object.fromEntries(new URLSearchParams(key).entries())) }).then(
      r => live && setFound(r.ok ? r.value : NOTHING),
    );
    return () => {
      live = false;
    };
  }, [key]);
  useEffect(() => {
    void call("listNotificationFilters").then(r => r.ok && setFacets(r.value));
  }, []);
  const markAllRead = useCallback(async () => {
    await call("markNotificationsRead", { body: {} });
    await read();
  }, [read]);
  return { q, key, ...found, facets, markAllRead };
}
