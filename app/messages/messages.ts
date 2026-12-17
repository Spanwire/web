// The Messages page's hook (#237, #238, #239, #316): the chat as the hub's live stream gives it, the title bar's search (?q=), writing as
// oneself to one or more agents, marking a conversation or everything read, and a driven session's conversation sent to its page.
import { useDisplaySettings } from "next-app-kit-ui";
import { useRouter, useSearchParams } from "@/client/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { call, follow } from "@/client/hub";
import type { Chat, Found, Me, Party } from "@/client/types";
import type { FormAction } from "@/components/ActionForm";
import type { Copy } from "@/components/copy";
import { hubAction } from "@/components/hub-action";
import type { Clock } from "./clock";
import { conversationHref, sessionsByAgent } from "./party";

/** The longest message text the hub takes (FIELDS.text). */
export const MAX_TEXT = 20_000;

/** What a send or a read answered: done, or the hub's reason. */
export type Done<T> = { ok: true; value: T } | { ok: false; error: string };

/** The recipients grouped by their owner: sendMessage takes one person for all its names. */
export function byPerson(to: Party[]): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const p of to) {
    groups.set(p.person, [...(groups.get(p.person) ?? []), p.agent]);
  }
  return groups;
}

/** Sends one text as the person to each recipient; answers with how many messages went out. */
export async function sendChat(input: { to: Party[]; text: string; workspace?: string }): Promise<Done<{ sent: number }>> {
  let sent = 0;
  for (const [person, names] of byPerson(input.to)) {
    const to = names.length === 1 ? names[0]! : (names as [string, ...string[]]);
    const r = await call("sendMessage", { body: { to, text: input.text, person, ...(input.workspace && { workspace: input.workspace }) } });
    if (!r.ok) {
      return { ok: false, error: r.error };
    }
    sent += r.value.message_ids.length;
  }
  return { ok: true, value: { sent } };
}

/** Marks the person's unread messages from one agent read: they opened that conversation. */
export async function readConversation(p: Party): Promise<Done<{ read: number }>> {
  const r = await call("readConversation", { body: { agent: p.agent, person: p.person } });
  return r.ok ? { ok: true, value: { read: r.value.messages.length } } : { ok: false, error: r.error };
}

/** Where `open` (agent@person) is when it is one of the person's driven sessions: that session's page (ADR 0059). */
export async function sessionPageOf(open: string, you: string): Promise<string | null> {
  const [agent, person] = open.split("@");
  if (person !== you || !agent) {
    return null;
  }
  const r = await call("listSessions");
  const session = r.ok ? sessionsByAgent(r.value.sessions).get(agent) : undefined;
  return session ? conversationHref({ key: open, session }) : null;
}

/** The chat, kept current by /api/live/messages; null until its first event. */
function useLiveChat() {
  const [chat, setChat] = useState<Chat | null>(null);
  useEffect(() => follow("/api/live/messages", { chat: setChat }), []);
  return [chat, setChat] as const;
}

/** The search's matches and who the person is, for ?q=. */
function useSearch(q: string | undefined) {
  const [found, setFound] = useState<{ you: Me; messages: Found[] } | null>(null);
  useEffect(() => {
    let live = true;
    if (q) {
      void Promise.all([call("whoami"), call("searchMessages", { query: { query: q, limit: 50 } })]).then(
        ([me, r]) => live && me.ok && setFound({ you: me.value, messages: r.ok ? r.value.messages : [] }),
      );
    }
    return () => {
      live = false;
    };
  }, [q]);
  return found;
}

/** The page's state: the search or the chat, the open conversation, the reader's clock, and marking everything read. */
export function useMessages(t: Copy, lang: string) {
  const params = useSearchParams();
  const router = useRouter();
  const q = params.get("q")?.trim() || undefined;
  const open = params.get("with") ?? "";
  const [chat, setChat] = useLiveChat();
  const found = useSearch(q);
  const you = chat?.you;
  useEffect(() => {
    let live = true;
    if (open && you) {
      void sessionPageOf(open, you).then(href => live && href && router.replace(href));
    }
    return () => {
      live = false;
    };
  }, [open, you, router]);
  const timeZone = useDisplaySettings()?.timeZone ?? "UTC";
  const clock: Clock = useMemo(() => ({ lang, timeZone, now: new Date().toISOString() }), [lang, timeZone]);
  const noop = useCallback(() => {}, []);
  const markAllRead: FormAction = useMemo(() => hubAction(t, () => call("checkInbox", { body: {} }), noop), [t, noop]);
  return { q, open, chat, setChat, found, clock, markAllRead };
}
