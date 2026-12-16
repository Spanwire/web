import { useDates } from "next-app-kit-ui";
import Link from "@/components/Link";
import type { Language } from "@/client/language";
import type { Found, Me } from "@/client/types";
import { copyFor, type Copy } from "@/components/copy";
import { ActionForm, type FormAction } from "@/components/ActionForm";
import { fill } from "@/components/fill";
import { NAV_ICONS } from "@/components/icons";
import { Page } from "@/components/shell/AppShell";
import { AppShell } from "@/components/shell/Shell";
import { PageHeader } from "@/components/shell/PageHeader";
import { Button } from "@/components/ui/button";
import { Chat } from "./Chat";
import { MessagesTable } from "./MessageParts";
import { MAX_TEXT, useMessages } from "./messages";

/** The tab's action while something is unread: marking everything read. */
function MarkAllRead({ unread, markRead, t }: { unread: number; markRead: FormAction; t: Copy }) {
  if (!unread) {
    return null;
  }
  return (
    <ActionForm action={markRead} submit={t.dash.markRead} failed={t.failed}>
      <input type="hidden" name="done" value={t.dash.markedRead} />
    </ActionForm>
  );
}

/** What the title bar's search found (?q=): the matching messages as a log, and the way back to the chat. */
function SearchResults({ q, found, t }: { q: string; found: { you: Me; messages: Found[] } | null; t: Copy }) {
  const stamp = useDates("short");
  return (
    <Page
      title={fill(t.messagesPage.searchResults, { q })}
      icon={NAV_ICONS.messages}
      actions={
        <Button asChild variant="ghost" size="sm">
          <Link href="/messages">{t.messagesPage.clearSearch}</Link>
        </Button>
      }
    >
      {found && <MessagesTable messages={found.messages} you={found.you} stamp={stamp} t={t} />}
    </Page>
  );
}

/** The tab: an open conversation is a tab of its own, named after the agent; the list and a new message are the area's root. */
function tabOf(open: string | undefined, chat: { conversations: { key: string; agent: string }[] }, t: Copy) {
  const c = open ? chat.conversations.find(x => x.key === open) : undefined;
  if (!open || open === "new") {
    return { title: t.messagesPage.title, area: true };
  }
  return { title: c?.agent ?? open.split("@")[0]!, href: `/messages?with=${encodeURIComponent(open)}` };
}

/**
 * The person's messages as a chat (#239): one conversation per agent they write with, live (#238), and new messages to agents picked from
 * suggestions (#237). The side bar's search (?q=) lists the matching messages instead.
 */
export function MessagesView({ lang }: { lang: Language }) {
  const t = copyFor(lang);
  const { q, open, chat, setChat, found, clock, markAllRead } = useMessages(t, lang);
  const place = { nav: "messages" as const, here: t.nav.messages };
  if (q) {
    return (
      <AppShell lang={lang} place={place}>
        <SearchResults q={q} found={found} t={t} />
      </AppShell>
    );
  }
  const unread = chat?.conversations.reduce((n, c) => n + c.unread, 0) ?? 0;
  return (
    <AppShell lang={lang} place={place}>
      <main className="flex h-full min-h-0 flex-col">
        <PageHeader
          {...tabOf(open || undefined, chat ?? { conversations: [] }, t)}
          icon={NAV_ICONS.messages}
          actions={<MarkAllRead unread={unread} markRead={markAllRead} t={t} />}
        />
        <div className="min-h-0 flex-1">{chat && <Chat chat={chat} setChat={setChat} open={open} clock={clock} maxText={MAX_TEXT} t={t.chat} />}</div>
      </main>
    </AppShell>
  );
}
