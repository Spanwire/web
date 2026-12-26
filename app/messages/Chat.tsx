// The Messages page as a chat (#239): the person's conversations on the left (unread counts, the other side's state), the open one on the
// right with its composer; ?with=<agent>@<person> opens one, ?with=new writes a new message to agents picked from suggestions (#237). It
// follows /api/live/messages (messages.ts), so a message to or from the person appears without a reload (#238). On a phone the list and the open
// conversation take turns.
import { useDates } from "next-app-kit-ui";
import Link from "@/components/Link";
import { useRouter } from "@/client/navigation";
import { useCallback, useState, type Dispatch, type SetStateAction } from "react";
import type { Chat as ChatData, Conversation, Reachable } from "@/client/types";
import type { Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { whenOf, type Clock } from "./clock";
import { Composer } from "./Composer";
import { keyOf, conversationHref } from "./party";
import { RecipientPicker } from "./RecipientPicker";
import { Thread } from "./Thread";

/** One conversation in the list: initials, name, its last line, when, and its unread count. */
function Row({ c, current, clock, you, t }: { c: Conversation; current: boolean; clock: Clock; you: string; t: Copy["chat"] }) {
  const last = c.last.mine ? `${t.you}: ${c.last.text}` : c.last.text;
  const time = useDates("clock");
  return (
    <li>
      <Link
        href={conversationHref(c)}

        aria-current={current ? "page" : undefined}
        data-testid="conversation"
        className={cn("grid grid-cols-[1fr_auto] gap-x-2 border-b border-border px-3 py-2 hover:bg-muted", current && "bg-primary-soft hover:bg-primary-soft")}
      >
        <span className="truncate text-[13px] font-medium">
          {c.agent}
          {c.person !== you && <span className="font-normal text-muted-foreground"> · {c.person}</span>}
        </span>
        <span className="text-[11px] text-faint">{whenOf(c.last.at, clock, time)}</span>
        <span className="truncate text-[12px] text-muted-foreground">{last}</span>
        {c.unread > 0 ? (
          <span className="justify-self-end rounded-full bg-primary px-1.5 text-[11px] text-primary-foreground" aria-label={fill(t.unread, { n: c.unread })}>
            {c.unread}
          </span>
        ) : (
          <span />
        )}
      </Link>
    </li>
  );
}

type ListProps = { chat: ChatData; open: string; clock: Clock; t: Copy["chat"] };

/** The list of conversations, beside the open one on a desktop and instead of it on a phone, with New message on top. */
function List({ chat, open, clock, t }: ListProps) {
  return (
    <nav aria-label={t.conversations} className={cn("flex min-h-0 flex-col border-border nav:border-r", open && "max-nav:hidden")}>
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <h2 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{t.conversations}</h2>
        <Button asChild size="sm" variant={open === "new" ? "default" : "secondary"}>
          <Link href="/messages?with=new">
            <Icon icon={ACTION_ICONS.compose} />
            {t.newMessage}
          </Link>
        </Button>
      </div>
      {chat.conversations.length ? (
        <ul className="min-h-0 flex-1 overflow-y-auto pb-(--safe-bottom)">
          {chat.conversations.map(c => (
            <Row key={c.key} c={c} current={c.key === open} clock={clock} you={chat.you} t={t} />
          ))}
        </ul>
      ) : (
        <p className="px-3 py-4 text-[13px] text-muted-foreground">{t.noConversations}</p>
      )}
    </nav>
  );
}

/** The workspaces every picked recipient is in: where one message can reach them all. */
function sharedWorkspaces(picked: Reachable[]) {
  const [first, ...rest] = picked;
  return (first?.workspaces ?? []).filter(w => rest.every(p => p.workspaces.some(x => x.id === w.id)));
}

/** A new message: the To field with suggestions, then the composer; one recipient opens that conversation once sent. */
function NewMessage({ chat, maxText, t }: { chat: ChatData; maxText: number; t: Copy["chat"] }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Reachable[]>([]);
  const [note, setNote] = useState("");
  const shared = sharedWorkspaces(picked);
  return (
    <section aria-label={t.newMessage} className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <Link href="/messages" className="nav:hidden" aria-label={t.back}>
          <Icon icon={ACTION_ICONS.back} />
        </Link>
        <h2 className="text-[13px] font-semibold">{t.newMessage}</h2>
      </div>
      <div className="flex-1 px-3 py-3">
        <RecipientPicker directory={chat.directory} recent={chat.conversations} picked={picked} setPicked={setPicked} workspace="" you={chat.you} t={t} />
        {note && <output className="mt-2 block text-[12px] text-success">{note}</output>}
      </div>
      <Composer
        to={picked}
        workspaces={shared}
        label={t.newMessage}
        maxText={maxText}
        t={t}
        onSent={() => {
          if (picked.length === 1) {
            router.push(`/messages?with=${encodeURIComponent(keyOf(picked[0]!))}`);
            return;
          }
          setNote(fill(t.sentTo, { n: picked.length }));
          setPicked([]);
        }}
      />
    </section>
  );
}

/** The line the person just sent, shown at once as sent until the live chat brings it back. */
function withPending(c: Conversation, pending: string[], at: string): Conversation {
  const lines = pending.map((text, i) => ({ id: `pending-${i}`, text, at, mine: true, read: false, workspace: "" }));
  return { ...c, lines: [...c.lines, ...lines] };
}

type Props = { chat: ChatData; setChat: Dispatch<SetStateAction<ChatData | null>>; open: string; clock: Clock; maxText: number; t: Copy["chat"] };

/** The chat with the conversation `key` read: no unread lines left in it. */
function readIn(c: ChatData, key: string): ChatData {
  const read = (x: Conversation) => ({ ...x, unread: 0, lines: x.lines.map(l => ({ ...l, read: true })) });
  return { ...c, conversations: c.conversations.map(x => (x.key === key ? read(x) : x)) };
}

/** The open conversation: one in the list, or an agent picked from the directory (empty until the first message); null for none. */
function currentOf(chat: ChatData, open: string, now: string): Conversation | null {
  const found = chat.conversations.find(c => c.key === open);
  if (found) {
    return found;
  }
  const reachable = chat.directory.find(d => keyOf(d) === open);
  if (!reachable) {
    return null;
  }
  const last = { id: "", text: "", at: now, mine: true, read: true, workspace: "" };
  return { ...reachable, key: open, lines: [], unread: 0, last, agentInfo: reachable, session: null };
}

/** Lines sent since the chat last came from the server, shown at once; a newer chat (which has them) makes them stale. */
function usePending(chat: ChatData) {
  const [pending, setPending] = useState<{ key: string; texts: string[]; base: ChatData | null }>({ key: "", texts: [], base: null });
  const fresh = (key: string) => pending.base === chat && pending.key === key;
  const shown = (c: Conversation, now: string) => (fresh(c.key) ? withPending(c, pending.texts, now) : c);
  const add = (key: string, text: string) => setPending(p => ({ key, texts: p.base === chat && p.key === key ? [...p.texts, text] : [text], base: chat }));
  return { shown, add };
}

/** The chat: the list, and the open conversation, the new message, or a hint to pick one. */
export function Chat({ chat, setChat, open, clock, maxText, t }: Props) {
  const pending = usePending(chat);
  const markRead = useCallback(() => setChat(c => c && readIn(c, open)), [open, setChat]);
  const current = currentOf(chat, open, clock.now);
  return (
    <div className="grid h-full min-h-0 nav:grid-cols-[minmax(14rem,18rem)_minmax(0,1fr)]" data-testid="chat">
      <List chat={chat} open={open} clock={clock} t={t} />
      <div className={cn("flex min-h-0 flex-col", !open && "max-nav:hidden")}>
        {open === "new" && <NewMessage chat={chat} maxText={maxText} t={t} />}
        {current && (
          <Thread
            c={pending.shown(current, clock.now)}
            you={chat.you}
            clock={clock}
            maxText={maxText}
            onRead={markRead}
            onSent={text => pending.add(current.key, text)}
            t={t}
          />
        )}
        {open !== "new" && !current && <p className="px-4 py-6 text-[13px] text-muted-foreground max-nav:hidden">{t.pickConversation}</p>}
      </div>
    </div>
  );
}
