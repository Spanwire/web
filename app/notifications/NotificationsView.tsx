import Link from "@/components/Link";
import { useDates } from "next-app-kit-ui";
import type { ListNotificationFiltersOk } from "@/client/hub-types";
import type { Language } from "@/client/language";
import type { Notification } from "@/client/types";
import { copyFor } from "@/components/copy";
import { NAV_ICONS } from "@/components/icons";
import { NotificationLine } from "@/components/notifications/NotificationLine";
import { kindLabel, type NotificationsCopy } from "@/components/notifications/text";
import { Page } from "@/components/shell/AppShell";
import { AppShell } from "@/components/shell/Shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { filterOf, pageHref, useNotifications, type Query } from "./notifications";

const CARD = "rounded-2xl border border-border bg-card";

/** One filter: a label and a select of what the notifications name, "Any" first. */
function Choice({ name, label, value, any, options }: { name: string; label: string; value?: string; any: string; options: { id: string; name: string }[] }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={`filter-${name}`}>{label}</Label>
      <NativeSelect id={`filter-${name}`} name={name} defaultValue={value ?? ""}>
        <NativeSelectOption value="">{any}</NativeSelectOption>
        {options.map(o => (
          <NativeSelectOption key={o.id} value={o.id}>
            {o.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

/** The filters as a form that loads the page with them in its address (it works without JavaScript). */
function Filters({ q, facets, t }: { q: Query; facets: ListNotificationFiltersOk; t: NotificationsCopy }) {
  const sessions = facets.sessions.map(x => ({ id: x.id, name: x.station ? `${x.name} · ${x.station}` : x.name }));
  return (
    <form action="/notifications" method="get" aria-label={t.filters} className={`${CARD} grid gap-3 p-4`}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Choice name="station" label={t.station} value={q.station} any={t.any} options={facets.stations} />
        <Choice name="session" label={t.session} value={q.session} any={t.any} options={sessions} />
        <Choice name="agent" label={t.agent} value={q.agent} any={t.any} options={facets.agents} />
        <Choice name="kind" label={t.kind} value={q.kind} any={t.any} options={facets.kinds.map(k => ({ id: k, name: kindLabel(t, k) }))} />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid min-w-60 flex-1 gap-1.5">
          <Label htmlFor="filter-q">{t.search}</Label>
          <Input id="filter-q" name="q" type="search" defaultValue={q.q ?? ""} placeholder={t.searchPlaceholder} maxLength={200} />
        </div>
        <label className="flex h-9 items-center gap-2 text-sm">
          <input type="checkbox" name="unread" value="1" defaultChecked={q.unread === "1"} className="size-4 accent-primary" />
          {t.onlyUnread}
        </label>
        <Button type="submit">{t.apply}</Button>
        <Button asChild variant="ghost">
          <Link href="/notifications">{t.clear}</Link>
        </Button>
      </div>
    </form>
  );
}

/** The links to older notifications and back to the newest, where there are any. */
function Paging({ more, q, older, t }: { more: boolean; q: Query; older: number; t: NotificationsCopy }) {
  if (!more && !q.before) {
    return null;
  }
  return (
    <nav className="flex gap-3">
      {q.before && (
        <Button asChild variant="ghost">
          <Link href={pageHref(q)}>{t.newest}</Link>
        </Button>
      )}
      {more && (
        <Button asChild variant="secondary">
          <Link href={pageHref(q, older)}>{t.older}</Link>
        </Button>
      )}
    </nav>
  );
}

type ListProps = { notifications: Notification[]; more: boolean; q: Query; t: NotificationsCopy; when: (at: string) => string };

/** The notifications found, newest first, with the links to older ones and back to the newest. */
function NotificationList({ notifications, more, q, t, when }: ListProps) {
  if (!notifications.length) {
    const filtered = Object.values(filterOf(q)).length > 1;
    return <p className="text-sm text-muted-foreground">{filtered ? t.noMatch : t.none}</p>;
  }
  return (
    <>
      <ul className={`${CARD} grid`} aria-label={t.title}>
        {notifications.map(n => (
          <li key={n.id} className="border-b border-border last:border-b-0">
            <NotificationLine n={n} t={t} when={when(n.createdAt)} unread={!n.read} />
          </li>
        ))}
      </ul>
      <Paging more={more} q={q} older={notifications.at(-1)!.id} t={t} />
    </>
  );
}

/** "Mark all read", while anything is unread. */
function MarkAllRead({ unread, label, markAllRead }: { unread: number; label: string; markAllRead: () => void }) {
  if (!unread) {
    return null;
  }
  return (
    <Button variant="secondary" onClick={markAllRead}>
      {label}
    </Button>
  );
}

/**
 * Every notification of the person (ADR 0053), newest first, narrowed by station, session, agent, kind and words, a page at a time;
 * marking all read is a button. The bell in the top bar shows the newest few. What it shows is useNotifications'.
 */
export function NotificationsView({ lang }: { lang: Language }) {
  const c = copyFor(lang).notifications;
  const { q, key, notifications, unread, more, facets, markAllRead } = useNotifications();
  const when = useDates("long");
  return (
    <AppShell lang={lang} place={{ here: c.title }}>
      <Page
        title={c.title}
        icon={NAV_ICONS.notifications}
        intro={c.intro}
        actions={<MarkAllRead unread={unread} label={c.markAllRead} markAllRead={() => void markAllRead()} />}
      >
        {/* Keyed by the query, so the fields show it again after Clear or Back (they are uncontrolled). */}
        <Filters key={key} q={q} facets={facets} t={c} />
        <NotificationList notifications={notifications} more={more} q={q} t={c} when={when} />
      </Page>
    </AppShell>
  );
}
