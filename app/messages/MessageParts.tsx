// The Messages page's search results (MessagesView.tsx, ?q=): the matching messages as a log, each with its state.
import type { Stamp } from "next-app-kit/display";
import type { Found } from "@/client/types";
import type { Copy } from "@/components/copy";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type You = { handle: string; email: string };
type State = { variant: "outline" | "neutral" | "warning" | "success"; text: string };

/** Whether a message was written to the person themselves (their person agent) and is still unread. */
export function isUnreadForYou(m: Found, you: You): boolean {
  return !m.read && isToYou(m, you);
}

function isToYou(m: Found, you: You): boolean {
  return m.to === you.handle && m.to_person === you.handle;
}

/** A message's state in words: sent by the person, read or unread when it was to them, else read or waiting (search_messages knows no delivered). */
function stateOf(m: Found, you: You, t: Copy): State {
  if (m.from_person === you.handle && m.from === you.handle) {
    return { variant: "outline", text: t.messagesPage.sentByYou };
  }
  if (isToYou(m, you)) {
    return m.read ? { variant: "neutral", text: t.messagesPage.read } : { variant: "warning", text: t.dash.unread };
  }
  return m.read ? { variant: "neutral", text: t.grid.read } : { variant: "warning", text: t.grid.waiting };
}

/** The person's messages as a log: time, from and to, workspace, text and state; unread ones marked at the edge. */
export function MessagesTable({ messages, you, stamp, t }: { messages: Found[]; you: You; stamp: Stamp; t: Copy }) {
  const p = t.messagesPage;
  if (!messages.length) {
    return <p className="text-sm text-muted-foreground">{t.dash.noMessages}</p>;
  }
  return (
    <div className="rounded-2xl border border-border bg-card">
      <Table data-testid="messages" aria-label={t.dash.messages}>
        <TableHeader>
          <TableRow>
            <TableHead>{p.colTime}</TableHead>
            <TableHead>{p.colRoute}</TableHead>
            <TableHead className="max-wide:hidden">{p.colWorkspace}</TableHead>
            <TableHead className="w-full max-nav:hidden">{p.colText}</TableHead>
            <TableHead>{p.colState}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="tabular-nums text-label">
          {messages.map(m => (
            <MessageRow key={m.id} m={m} you={you} stamp={stamp} t={t} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function MessageRow({ m, you, stamp, t }: { m: Found; you: You; stamp: Stamp; t: Copy }) {
  const st = stateOf(m, you, t);
  return (
    <TableRow data-testid="message-row" className={isUnreadForYou(m, you) ? "shadow-[inset_2px_0_0_var(--signal)]" : undefined}>
      <TableCell className="whitespace-nowrap text-faint">
        <time dateTime={m.created_at}>{stamp(m.created_at)}</time>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <span className="flex items-baseline gap-1">
          {m.from}
          <Icon icon={ACTION_ICONS.to} className="text-signal" />
          <span className="sr-only">{t.grid.routeTo}</span>
          {isToYou(m, you) ? t.dash.toYou : m.to}
        </span>
      </TableCell>
      <TableCell className="text-muted-foreground max-wide:hidden">{m.workspace}</TableCell>
      <TableCell className="max-w-0 text-muted-foreground max-nav:hidden">
        <span className="block truncate" title={m.text}>
          {m.text}
        </span>
      </TableCell>
      <TableCell>
        <Badge variant={st.variant} dot>
          {st.text}
        </Badge>
      </TableCell>
    </TableRow>
  );
}
